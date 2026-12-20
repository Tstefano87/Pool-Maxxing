// Tournaments in Firestore (see firestore.rules):
//   events/{id}              the tournament: course, format, players, groups, status
//   events/{id}/cards/{uid}  one golfer's scorecard, updated live as holes are entered
//   eventCodes/{code}        { eventId }: finds a private tournament from its access code
import {
  arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, onSnapshot, query,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Card, Course, Format, Group } from './scoring';

export const EVENTS = 'events';
export const EVENT_CODES = 'eventCodes';
export const MAX_PLAYERS = 144;

export type Visibility = 'public' | 'private';
export type Status = 'open' | 'live' | 'done';

export type EventDoc = {
  id: string;
  name: string;
  hostUid: string;
  visibility: Visibility;
  /** Only members can read a private tournament, so only they see its code. */
  accessCode: string | null;
  maxPlayers: number;
  startsAt: Date;
  format: Format;
  handicaps: boolean;
  course: Course;
  memberUids: string[];
  groups: Group[];
  /** Who keeps each golfer's card besides the golfer and host: uid → scorer uid (from groups). */
  scorers: Record<string, string>;
  /** open: taking players; live: scoring; done: final. */
  status: Status;
};

export type NewEvent = Pick<EventDoc, 'name' | 'visibility' | 'maxPlayers' | 'startsAt' | 'format' | 'handicaps' | 'course'> & { playing: boolean };

const appError = (code: string) => Object.assign(new Error(code), { code });

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ACCESS_CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** 8 characters from a 31-letter alphabet (no 0/O, 1/I/L): about 850 billion codes. */
export function makeAccessCode(randomBytes: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  let code = '';
  while (code.length < 8) for (const b of randomBytes(16)) if (b < 248 && code.length < 8) code += CODE_ALPHABET[b % 31]; // 248 = 8 × 31, no bias
  return code;
}

export function fromDoc(id: string, d: any): EventDoc {
  return {
    ...d,
    id,
    startsAt: d.startsAt instanceof Timestamp ? d.startsAt.toDate() : new Date(d.startsAt),
    accessCode: d.accessCode ?? null,
    memberUids: d.memberUids ?? [],
    groups: d.groups ?? [],
    scorers: d.scorers ?? {},
  };
}

/** Scorers map from groups: everyone in a group is scored by its scorer. */
export const scorersOf = (groups: Group[]) =>
  Object.fromEntries(groups.flatMap((g) => (g.scorerUid ? g.uids.filter((u) => u !== g.scorerUid).map((u) => [u, g.scorerUid]) : [])));

/** Creates the tournament and (private) claims its access code, in one write. Returns its id. */
export async function createEvent(e: NewEvent, uid: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = doc(collection(db, EVENTS));
    const accessCode = e.visibility === 'private' ? makeAccessCode() : null;
    const batch = writeBatch(db);
    batch.set(ref, {
      name: e.name.trim(),
      hostUid: uid,
      visibility: e.visibility,
      accessCode,
      maxPlayers: e.maxPlayers,
      startsAt: Timestamp.fromDate(e.startsAt),
      format: e.format,
      handicaps: e.handicaps,
      course: e.course,
      memberUids: e.playing ? [uid] : [],
      groups: [],
      scorers: {},
      status: 'open',
      createdAt: serverTimestamp(),
    });
    if (accessCode) batch.set(doc(db, EVENT_CODES, accessCode), { eventId: ref.id });
    try {
      await batch.commit();
      return ref.id;
    } catch (err: any) {
      // Retry only if the random code was already taken.
      if (err?.code !== 'permission-denied' || !accessCode || !(await getDoc(doc(db, EVENT_CODES, accessCode)).catch(() => null))?.exists()) throw err;
    }
  }
  throw appError('app/code-collision');
}

const byStart = (a: EventDoc, b: EventDoc) => a.startsAt.getTime() - b.startsAt.getTime();

/** Tournaments you play in or host. */
export async function listMine(uid: string) {
  const [playing, hosting] = await Promise.all([
    getDocs(query(collection(db, EVENTS), where('memberUids', 'array-contains', uid))),
    getDocs(query(collection(db, EVENTS), where('hostUid', '==', uid))),
  ]);
  const all = new Map([...playing.docs, ...hosting.docs].map((d) => [d.id, fromDoc(d.id, d.data())]));
  return [...all.values()].sort(byStart);
}

/** Public tournaments not finished yet, soonest first. */
export async function listPublic() {
  const snap = await getDocs(query(collection(db, EVENTS), where('visibility', '==', 'public'), where('status', 'in', ['open', 'live'])));
  return snap.docs.map((d) => fromDoc(d.id, d.data())).sort(byStart);
}

export async function joinPublic(id: string, uid: string) {
  try {
    await updateDoc(doc(db, EVENTS, id), { memberUids: arrayUnion(uid) });
  } catch (e: any) {
    throw e?.code === 'permission-denied' ? appError('app/join-closed') : e;
  }
}

/** Finds a private tournament by its code and joins it. Returns its id. */
export async function joinWithCode(raw: string, uid: string) {
  const code = normalizeCode(raw);
  if (!ACCESS_CODE_RE.test(code)) throw appError('app/bad-code');
  const found = await getDoc(doc(db, EVENT_CODES, code));
  if (!found.exists()) throw appError('app/bad-code');
  const id = found.data().eventId as string;
  try {
    await updateDoc(doc(db, EVENTS, id), { memberUids: arrayUnion(uid), lastJoin: { uid, code } });
  } catch (e: any) {
    throw e?.code === 'permission-denied' ? appError('app/join-closed') : e;
  }
  return id;
}

export async function leaveEvent(id: string, uid: string) {
  await updateDoc(doc(db, EVENTS, id), { memberUids: arrayRemove(uid) });
}

/** Host changes: settings, players, groups (scorers follow the groups), status. */
export async function updateEvent(id: string, patch: Partial<Pick<EventDoc, 'name' | 'maxPlayers' | 'startsAt' | 'format' | 'handicaps' | 'course' | 'memberUids' | 'groups' | 'status'>>) {
  const data: Record<string, unknown> = { ...patch };
  if (patch.startsAt) data.startsAt = Timestamp.fromDate(patch.startsAt);
  if (patch.groups) data.scorers = scorersOf(patch.groups);
  await updateDoc(doc(db, EVENTS, id), data);
}

export async function deleteEvent(e: EventDoc) {
  const batch = writeBatch(db);
  for (const c of (await getDocs(collection(db, EVENTS, e.id, 'cards'))).docs) batch.delete(c.ref);
  if (e.accessCode) batch.delete(doc(db, EVENT_CODES, e.accessCode));
  batch.delete(doc(db, EVENTS, e.id));
  await batch.commit();
}

/** Saves a golfer's card (by the golfer, their group's scorer or the host). */
export async function saveCard(eventId: string, card: Card, byUid: string) {
  await setDoc(doc(db, EVENTS, eventId, 'cards', card.uid), {
    index: card.index,
    strokes: card.strokes,
    updatedBy: byUid,
    updatedAt: serverTimestamp(),
  });
}

/** Live tournament and its cards. Returns an unsubscribe function. */
export function watchEvent(id: string, on: { event: (e: EventDoc | null) => void; cards: (c: Record<string, Card>) => void; error: (e: unknown) => void }) {
  const stopEvent = onSnapshot(doc(db, EVENTS, id), (s) => on.event(s.exists() ? fromDoc(s.id, s.data()) : null), on.error);
  const stopCards = onSnapshot(
    collection(db, EVENTS, id, 'cards'),
    (s) => on.cards(Object.fromEntries(s.docs.map((d) => [d.id, { uid: d.id, index: d.data().index ?? null, strokes: d.data().strokes ?? [] }]))),
    on.error,
  );
  return () => {
    stopEvent();
    stopCards();
  };
}

