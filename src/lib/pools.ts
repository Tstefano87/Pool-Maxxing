// Pools any user can host and join (see firestore.rules: pools, hosts, poolCodes).
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  runTransaction,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  ACCESS_CODE_RE,
  eventEndsAt,
  eventStartsAt,
  makeAccessCode,
  normalizeCode,
  PUBLIC_JOIN_CUTOFF_MS,
  toScoring,
  type DraftOrderMethod,
  type DraftType,
  type PoolSetup,
  type Visibility,
} from '../domain/poolSetup';
import type { Scoring } from '../domain/types';
import type { TourEvent } from '../domain/tournaments';
import { onTheClock, type DraftDoc } from '../domain/hostedState';
import type { PoolRecord } from '../domain/history';
import { pickBlocker, withPick, type DraftPrefs, type WildCard } from '../domain/draftRoom';

export const POOLS = 'pools';
export const HOSTS = 'hosts';
export const POOL_CODES = 'poolCodes';
export const POOL_DRAFTS = 'poolDrafts';
export const EVENTS = 'events';

export type PoolStatus = 'open' | 'drafting' | 'live' | 'done';

export type HostedPool = {
  id: string;
  name: string;
  hostUid: string;
  eventId: string;
  eventName: string;
  eventStart: string;
  eventStartsAt: Date;
  eventEndsAt: Date;
  draftAt: Date;
  joinClosesAt: Date;
  draftType: DraftType;
  draftOrder: DraftOrderMethod;
  scoring: Scoring;
  visibility: Visibility;
  buyIn: number | null;
  wildCard: WildCard;
  /** Only members can read a private pool, so only they see its code. */
  accessCode: string | null;
  memberUids: string[];
  status: PoolStatus;
};

const appError = (code: string, message: string) => Object.assign(new Error(message), { code });

export function fromDoc(id: string, d: any): HostedPool {
  const date = (t: any) => (t instanceof Timestamp ? t.toDate() : new Date(t));
  return {
    id,
    ...d,
    eventStartsAt: date(d.eventStartsAt),
    eventEndsAt: date(d.eventEndsAt),
    draftAt: date(d.draftAt),
    joinClosesAt: date(d.joinClosesAt),
    accessCode: d.accessCode ?? null,
    buyIn: d.buyIn ?? null,
    wildCard: d.wildCard ?? 'none',
    memberUids: d.memberUids ?? [],
  };
}

/** How many pools this user is hosting right now (open, drafting or in progress). */
export async function hostedActiveCount(uid: string) {
  const snap = await getDoc(doc(db, HOSTS, uid));
  return snap.exists() ? (snap.data().active as number) ?? 0 : 0;
}

/** Creates the pool, bumps the host's count and (private) claims an access code, in one write. */
export async function createPool(setup: PoolSetup, event: TourEvent, uid: string): Promise<HostedPool> {
  const draftAt = new Date(setup.draftLocal);
  const isPublic = setup.visibility === 'public';
  const joinClosesAt = isPublic ? new Date(draftAt.getTime() - PUBLIC_JOIN_CUTOFF_MS) : draftAt;
  const hasHostDoc = (await getDoc(doc(db, HOSTS, uid))).exists();

  // A new random code can (very rarely) collide with an existing one; the rules reject that, so retry.
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = doc(collection(db, POOLS));
    const accessCode = isPublic ? null : makeAccessCode();
    const data = {
      name: setup.name.trim(),
      hostUid: uid,
      eventId: event.id,
      eventName: event.name,
      eventStart: event.start,
      eventStartsAt: Timestamp.fromDate(eventStartsAt(event)),
      eventEndsAt: Timestamp.fromDate(eventEndsAt(event)),
      draftAt: Timestamp.fromDate(draftAt),
      joinClosesAt: Timestamp.fromDate(joinClosesAt),
      draftType: setup.draftType,
      draftOrder: setup.draftOrder,
      scoring: toScoring(setup),
      visibility: setup.visibility,
      buyIn: setup.buyIn,
      wildCard: setup.wildCard,
      accessCode,
      memberUids: [uid],
      status: 'open',
      createdAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    batch.set(ref, data);
    batch.set(doc(db, HOSTS, uid), hasHostDoc ? { active: increment(1) } : { active: 1 }, { merge: true });
    if (accessCode) batch.set(doc(db, POOL_CODES, accessCode), { poolId: ref.id });
    try {
      await batch.commit();
      return fromDoc(ref.id, { ...data, createdAt: new Date() });
    } catch (e: any) {
      if (e?.code !== 'permission-denied') throw e;
      if ((await hostedActiveCount(uid)) >= 5) throw appError('app/host-limit', 'host-limit');
      if (!accessCode || !(await getDoc(doc(db, POOL_CODES, accessCode)).catch(() => null))?.exists()) throw e;
    }
  }
  throw appError('app/code-collision', 'code-collision');
}

/** Pools this user hosts or has joined. */
export async function listMyPools(uid: string) {
  const snap = await getDocs(query(collection(db, POOLS), where('memberUids', 'array-contains', uid)));
  return snap.docs.map((d) => fromDoc(d.id, d.data())).sort((a, b) => a.draftAt.getTime() - b.draftAt.getTime());
}

/** Public pools still taking members, soonest draft first. */
export async function listOpenPublicPools(now = new Date()) {
  const snap = await getDocs(
    query(collection(db, POOLS), where('visibility', '==', 'public'), where('status', '==', 'open')),
  );
  return snap.docs
    .map((d) => fromDoc(d.id, d.data()))
    .filter((p) => p.joinClosesAt > now)
    .sort((a, b) => a.draftAt.getTime() - b.draftAt.getTime());
}

export async function joinPublicPool(poolId: string, uid: string) {
  await updateDoc(doc(db, POOLS, poolId), { memberUids: arrayUnion(uid) });
}

/** Finds a private pool by its code and joins it. Returns the pool's id. */
export async function joinWithCode(raw: string, uid: string) {
  const code = normalizeCode(raw);
  if (!ACCESS_CODE_RE.test(code)) throw appError('app/bad-code', 'bad-code');
  const found = await getDoc(doc(db, POOL_CODES, code));
  if (!found.exists()) throw appError('app/bad-code', 'bad-code');
  const poolId = found.data().poolId as string;
  try {
    await updateDoc(doc(db, POOLS, poolId), { memberUids: arrayUnion(uid), lastJoin: { uid, code } });
  } catch (e: any) {
    // Already a member, joining closed, or the pool is full: the rules say no to all three.
    if (e?.code === 'permission-denied') throw appError('app/join-closed', 'join-closed');
    throw e;
  }
  return poolId;
}

export async function leavePool(poolId: string, uid: string) {
  await updateDoc(doc(db, POOLS, poolId), { memberUids: arrayRemove(uid) });
}

/** Host cancels a pool before its draft; frees the hosting slot and its access code. */
export async function deletePool(p: HostedPool, uid: string) {
  const batch = writeBatch(db);
  batch.delete(doc(db, POOLS, p.id));
  if (p.accessCode) batch.delete(doc(db, POOL_CODES, p.accessCode));
  batch.update(doc(db, HOSTS, uid), { active: increment(-1), closedPool: p.id });
  await batch.commit();
}

/** Host marks a finished pool done (after the event ends), freeing the hosting slot and saving
 *  its final standings to poolHistory/{id} in the same write. */
export async function closePool(p: HostedPool, uid: string, record: PoolRecord) {
  const batch = writeBatch(db);
  batch.update(doc(db, POOLS, p.id), { status: 'done' });
  batch.set(doc(db, 'poolHistory', p.id), { ...record, closedAt: serverTimestamp() });
  batch.update(doc(db, HOSTS, uid), { active: increment(-1), closedPool: p.id });
  await batch.commit();
}

/** Host starts the draft: locks the order, field and wild cards and closes joining, in one write. */
export async function startDraft(p: HostedPool, order: string[], field: string[], wildCards: string[] = []) {
  const draft: DraftDoc & { startedAt: unknown } = {
    hostUid: p.hostUid,
    order,
    draftType: p.draftType,
    teamSize: p.scoring.teamSize ?? 6,
    field,
    picks: [],
    taken: [],
    wildCards,
    wcTaken: {},
    status: 'live',
    startedAt: serverTimestamp(),
  };
  const batch = writeBatch(db);
  batch.set(doc(db, POOL_DRAFTS, p.id), draft);
  batch.update(doc(db, POOLS, p.id), { status: 'drafting' });
  await batch.commit();
}

/** Drafts a golfer for whoever is on the clock (you; anyone if you're the host; or any member
 *  for someone on auto draft). `pickNo` is the pick this is meant for, so a pick that lands
 *  after someone else's (two auto drafters at once) fails instead of going to the next team. */
export async function makePick(poolId: string, golfer: string, pickNo: number) {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, POOL_DRAFTS, poolId);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw appError('app/no-draft', 'no-draft');
    const d = snap.data() as DraftDoc;
    const slot = onTheClock(d);
    if (!slot) throw appError('app/draft-over', 'draft-over');
    if (d.picks.length !== pickNo) throw appError('app/pick-moved', 'pick-moved');
    if (d.taken.includes(golfer)) throw appError('app/golfer-taken', 'golfer-taken');
    if (pickBlocker(d, slot.uid, golfer)) throw appError('app/wild-card', 'wild-card');
    tx.update(ref, { ...withPick(d, slot.uid, golfer), status: d.picks.length + 1 === slot.total ? 'done' : 'live' });
  });
}

export const prefsDoc = (poolId: string, uid: string) => doc(db, POOL_DRAFTS, poolId, 'prefs', uid);

/** Your queue and auto-draft switch for a pool (readable by the pool's members, who make auto picks). */
export async function savePrefs(poolId: string, uid: string, prefs: DraftPrefs) {
  await setDoc(prefsDoc(poolId, uid), { queue: prefs.queue.slice(0, 100), auto: prefs.auto });
}
