import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { EVENTS, POOL_DRAFTS, type HostedPool } from './pools';
import { buildPoolRecord, type PoolRecord } from '../domain/history';
import { leaderboardUrl, parseLeaderboard } from '../domain/espn';
import type { DraftDoc, EventDoc } from '../domain/hostedState';
import type { Profile } from '../domain/profile';

export const POOL_HISTORY = 'poolHistory';

const appError = (code: string, message: string) => Object.assign(new Error(message), { code });

/** Final standings for a pool being closed: its draft plus the tournament's final ESPN scores. */
export async function finalRecord(p: HostedPool, espnId: string | undefined, profiles: Profile[] | null): Promise<PoolRecord> {
  const [draft, evSnap] = await Promise.all([getDoc(doc(db, POOL_DRAFTS, p.id)), getDoc(doc(db, EVENTS, p.eventId))]);
  let ev = (evSnap.data() as EventDoc | undefined) ?? null;
  if (espnId) {
    const r = await fetch(leaderboardUrl(espnId)).catch(() => null);
    const lb = r?.ok ? parseLeaderboard(await r.json()) : null;
    if (!lb) throw appError('app/no-final-scores', 'Couldn’t load the final scores from ESPN. Try again in a minute.');
    ev = { ...ev, field: lb.field, liveScores: lb.liveScores, par: lb.par, course: lb.course };
  }
  return buildPoolRecord(p, (draft.data() as DraftDoc | undefined) ?? null, ev, profiles);
}

/** Every finished pool you played in. */
export async function myHistory(uid: string): Promise<PoolRecord[]> {
  const s = await getDocs(query(collection(db, POOL_HISTORY), where('memberUids', 'array-contains', uid)));
  return s.docs.map((d) => d.data() as PoolRecord);
}
