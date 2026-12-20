// Tournaments in Firestore (see firestore.rules):
//   events/{id}              the tournament: course, format, players, groups, status
//   events/{id}/cards/{id}   a scorecard, updated live as holes are entered: a golfer's (id = uid),
//                            a scramble team's or a Ryder Cup ball's (ids in the tournament's `shared`)
//   eventCodes/{code}        { eventId }: finds a private tournament from its access code
//   screens/{code}           { eventId }: a TV code; screens/{code}/viewers/{uid} the devices showing it
import {
  arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, onSnapshot, query,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { PROFILES } from '../lib/profiles';
import { sharedCards, type Ryder } from './formats';
import { DEFAULT_OPTS, fitCard, type Card, type Course, type Format, type Group, type Opts } from './scoring';

export const EVENTS = 'events';
export const EVENT_CODES = 'eventCodes';
export const SCREENS = 'screens';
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
  opts: Opts;
  /** Teams, sessions and matches of a Ryder Cup; null for other formats. */
  ryder: Ryder | null;
  /** Shared card id → golfers who may write it (from the groups or Ryder Cup matches). */
  shared: Record<string, string[]>;
  /** Code a TV enters at /tv to show the leaderboard without an account; null until the host makes one. */
  screenCode: string | null;
};

export type NewEvent = Pick<EventDoc, 'name' | 'visibility' | 'maxPlayers' | 'startsAt' | 'format' | 'handicaps' | 'course' | 'opts' | 'ryder'> & { playing: boolean };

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

const SCREEN_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const SCREEN_CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/;
export const normalizeScreenCode = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);

/** 5 letters from 23 (no I, L, O), easy to type with a TV remote: about 6.4 million codes. */
export function makeScreenCode(randomBytes: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  let code = '';
  while (code.length < 5) for (const b of randomBytes(16)) if (b < 230 && code.length < 5) code += SCREEN_ALPHABET[b % 23]; // 230 = 10 × 23, no bias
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
    opts: { ...DEFAULT_OPTS, ...d.opts },
    ryder: d.ryder ?? null,
    shared: d.shared ?? {},
    screenCode: d.screenCode ?? null,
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
      opts: e.opts,
      ryder: e.format === 'ryder' ? e.ryder : null,
      shared: {},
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

type Patch = Partial<Pick<EventDoc, 'name' | 'maxPlayers' | 'startsAt' | 'format' | 'handicaps' | 'course' | 'memberUids' | 'groups' | 'status' | 'opts' | 'ryder'>>;

/** Host changes: settings, players, groups and Ryder Cup matches (scorers and shared cards follow them), status. */
export async function updateEvent(e: EventDoc, patch: Patch, raw: Record<string, unknown> = {}) {
  const next = { ...e, ...patch };
  const data: Record<string, unknown> = { ...patch, ...raw, shared: sharedCards(next.format, next.groups, next.ryder) };
  if (patch.startsAt) data.startsAt = Timestamp.fromDate(patch.startsAt);
  if (patch.groups) data.scorers = scorersOf(patch.groups);
  await updateDoc(doc(db, EVENTS, e.id), data);
}

/** Starts the round. Golfers without an index on their card get the one on their profile, kept
 *  for this tournament even if they change their profile later (as a real event would). */
export async function startRound(e: EventDoc, cards: Record<string, Card>, byUid: string) {
  const need = e.memberUids.filter((u) => cards[u]?.index == null);
  const found = await Promise.all(need.map((u) => getDoc(doc(db, PROFILES, u)).then((s) => s.data()?.handicapIndex ?? null, () => null)));
  const batch = writeBatch(db);
  need.forEach((u, k) => {
    if (found[k] == null) return;
    const card = fitCard(cards[u] ?? { uid: u, index: null, strokes: [] }, e.course);
    batch.set(doc(db, EVENTS, e.id, 'cards', u), { index: found[k], strokes: card.strokes, updatedBy: byUid, updatedAt: serverTimestamp() });
  });
  await batch.commit();
  await updateEvent(e, { status: 'live' });
}

/** Takes a golfer out of the tournament, its groups and its Ryder Cup teams and matches. The golfer
 *  list is changed in the database itself, so someone joining at the same moment isn't dropped. */
export async function removeGolfer(e: EventDoc, u: string) {
  const drop = (xs: string[]) => xs.filter((x) => x !== u);
  const side = { ...e.ryder?.side };
  delete side[u];
  await updateEvent(e, {
    groups: e.groups.map((g) => ({ ...g, uids: drop(g.uids), scorerUid: g.scorerUid === u ? drop(g.uids)[0] ?? '' : g.scorerUid })),
    ...(e.ryder && { ryder: { ...e.ryder, side, matches: e.ryder.matches.map((m) => ({ ...m, a: drop(m.a), b: drop(m.b) })) } }),
  }, { memberUids: arrayRemove(u) });
}

/** Host: gives the tournament a new TV code and retires the old one, so TVs on it stop updating. */
export async function newScreenCode(e: EventDoc) {
  for (let attempt = 0; ; attempt++) {
    const code = makeScreenCode();
    const batch = writeBatch(db);
    batch.update(doc(db, EVENTS, e.id), { screenCode: code });
    batch.set(doc(db, SCREENS, code), { eventId: e.id });
    if (e.screenCode) batch.delete(doc(db, SCREENS, e.screenCode));
    try {
      return await batch.commit();
    } catch (err: any) {
      if (err?.code !== 'permission-denied' || attempt >= 3) throw err; // a taken code is refused: draw another
    }
  }
}

/** A TV: finds the tournament for a code and signs this device up to show it. Null if there's no such code. */
export async function openScreen(raw: string, uid: string) {
  const code = normalizeScreenCode(raw);
  if (!SCREEN_CODE_RE.test(code)) return null;
  const s = await getDoc(doc(db, SCREENS, code));
  if (!s.exists()) return null;
  await setDoc(doc(db, SCREENS, code, 'viewers', uid), { at: serverTimestamp() });
  return s.data().eventId as string;
}

export async function deleteEvent(e: EventDoc) {
  const batch = writeBatch(db);
  for (const c of (await getDocs(collection(db, EVENTS, e.id, 'cards'))).docs) batch.delete(c.ref);
  if (e.accessCode) batch.delete(doc(db, EVENT_CODES, e.accessCode));
  if (e.screenCode) batch.delete(doc(db, SCREENS, e.screenCode));
  batch.delete(doc(db, EVENTS, e.id));
  await batch.commit();
}

/** Saves a card: a golfer's (by them, their group's scorer or the host) or a shared one (index null). */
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

