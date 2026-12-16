import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SCORES_DOC, STATE_DOC } from '../lib/paths';
import { decodeKeysDeep } from '../lib/keys';
import { defaultState, mergeState } from '../domain/state';
import { Pool } from '../domain/pool';
import type { Live } from '../domain/types';
import type { Profile } from '../domain/profile';
import { teamForEmail } from '../domain/members';
import { hostedState, type DraftDoc, type EventDoc } from '../domain/hostedState';
import { PROFILES } from '../lib/profiles';
import { EVENTS, fromDoc, POOL_DRAFTS, POOLS, type HostedPool } from '../lib/pools';
import { useFirebaseUser } from './useAuth';

type Status = 'idle' | 'connecting' | 'live' | 'offline' | 'error';
/** The original single pool (golfpool/state) is "classic"; the rest are hosted pools. */
export const CLASSIC = 'classic';
export type PoolChoice = { id: string; name: string; detail: string; hostedByMe: boolean };

type PoolValue = {
  /** The selected pool, as the scoring engine sees it. Empty when you aren't in any pool. */
  pool: Pool;
  loaded: boolean;
  status: Status;
  error: string | null;
  /** Every account's profile, once loaded (null until then). */
  profiles: Profile[] | null;
  /** Profile of the pool player with this team name, matched by email. */
  profileForTeam: (team: string) => Profile | undefined;
  /** Pools you can switch between. */
  choices: PoolChoice[];
  /** CLASSIC, a hosted pool's id, or null when you aren't in any pool. */
  currentId: string | null;
  select: (id: string) => void;
  /** The selected hosted pool, its draft and its event's shared data (null for classic). */
  hosted: HostedPool | null;
  draft: DraftDoc | null;
  eventDoc: EventDoc | null;
  /** Your hosted pools, live. */
  myPools: HostedPool[];
  /** Your team in the classic pool, and whether that team is an admin there. */
  classicTeam: string | null;
  classicAdmin: boolean;
};
type Scores = { liveScores?: Record<string, Live>; lastScoreSync?: any } | null;

const PoolContext = createContext<PoolValue | null>(null);
const STORE_KEY = 'pm.currentPool';

/**
 * Subscribes to the pools a verified user can see and exposes the selected one as a Pool
 * snapshot: the classic pool (golfpool/state + golfpool/scores) or a hosted pool
 * (pools/{id} + poolDrafts/{id} + events/{eventId}). Nothing is read before sign-in.
 */
export function PoolProvider({ children }: { children: ReactNode }) {
  const { fbUser } = useFirebaseUser();
  const readerUid = fbUser?.emailVerified ? fbUser.uid : null;

  const [raw, setRaw] = useState<Record<string, any> | null>(null);
  const [scores, setScores] = useState<Scores>(null);
  const [classicLoaded, setClassicLoaded] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [myPools, setMyPools] = useState<HostedPool[] | null>(null);
  const [draft, setDraft] = useState<DraftDoc | null>(null);
  const [eventDoc, setEventDoc] = useState<EventDoc | null>(null);
  const [stored, setStored] = useState<string | null>(() => localStorage.getItem(STORE_KEY));

  useEffect(() => {
    setRaw(null);
    setScores(null);
    setClassicLoaded(false);
    setError(null);
    setProfiles(null);
    setMyPools(null);
    if (!readerUid) {
      setStatus('idle');
      return;
    }
    setStatus('connecting');

    // Dev only: `./start.sh --mock` renders a local snapshot ({ golfpool: { state, scores } },
    // legacy percent-encoded keys allowed) instead of Firestore (sign-in is still real).
    const mockUrl = import.meta.env.DEV ? import.meta.env.VITE_MOCK_URL : undefined;
    if (mockUrl) {
      fetch(mockUrl)
        .then((r) => r.json())
        .then((j) => {
          setRaw(decodeKeysDeep(j.golfpool.state));
          setScores(decodeKeysDeep(j.golfpool.scores));
          setClassicLoaded(true);
          setStatus('live');
          setProfiles(j.profiles ?? []);
          setMyPools([]);
        })
        .catch((e) => {
          setStatus('error');
          setError(String(e));
        });
      return;
    }

    const onErr = (e: Error) => {
      setStatus('error');
      setError(e.message);
    };
    const offs = [
      onSnapshot(
        doc(db, ...STATE_DOC),
        { includeMetadataChanges: true },
        (snap) => {
          setRaw(snap.exists() ? snap.data() : null);
          setClassicLoaded(true);
          setStatus(snap.metadata.fromCache ? 'offline' : 'live');
        },
        onErr,
      ),
      onSnapshot(doc(db, ...SCORES_DOC), (snap) => setScores(snap.exists() ? (snap.data() as Scores) : null), onErr),
      onSnapshot(collection(db, PROFILES), (snap) => setProfiles(snap.docs.map((d) => d.data() as Profile)), onErr),
      onSnapshot(
        query(collection(db, POOLS), where('memberUids', 'array-contains', readerUid)),
        (snap) => setMyPools(snap.docs.map((d) => fromDoc(d.id, d.data()))),
        onErr,
      ),
    ];
    return () => offs.forEach((off) => off());
  }, [readerUid]);

  const classic = useMemo(() => {
    const S = mergeState(defaultState(), raw);
    S.liveScores = scores?.liveScores ?? {};
    S.lastScoreSync = scores?.lastScoreSync ?? null;
    return S;
  }, [raw, scores]);
  const classicTeam = fbUser ? teamForEmail(classic, fbUser.email) : null;
  const classicAdmin = !!(classicTeam && classic.users[classicTeam]?.isAdmin);

  // Finished pools go last; otherwise soonest draft first.
  const sortedPools = useMemo(
    () =>
      [...(myPools ?? [])].sort(
        (a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.draftAt.getTime() - b.draftAt.getTime(),
      ),
    [myPools],
  );

  const currentId = useMemo(() => {
    if (stored === CLASSIC && classicTeam) return CLASSIC;
    if (stored && sortedPools.some((p) => p.id === stored)) return stored;
    if (classicTeam) return CLASSIC;
    return sortedPools[0]?.id ?? null;
  }, [stored, classicTeam, sortedPools]);
  const hosted = currentId && currentId !== CLASSIC ? sortedPools.find((p) => p.id === currentId) ?? null : null;

  const select = useCallback((id: string) => {
    localStorage.setItem(STORE_KEY, id);
    setStored(id);
  }, []);

  // The selected hosted pool's draft and its event's scores.
  const hostedId = hosted?.id ?? null;
  const eventId = hosted?.eventId ?? null;
  useEffect(() => {
    setDraft(null);
    if (!hostedId) return;
    return onSnapshot(
      doc(db, POOL_DRAFTS, hostedId),
      (snap) => setDraft(snap.exists() ? (snap.data() as DraftDoc) : null),
      (e) => console.error('[pool] draft', e),
    );
  }, [hostedId]);
  useEffect(() => {
    setEventDoc(null);
    if (!eventId) return;
    return onSnapshot(
      doc(db, EVENTS, eventId),
      (snap) => setEventDoc(snap.exists() ? (snap.data() as EventDoc) : null),
      (e) => console.error('[pool] event', e),
    );
  }, [eventId]);

  const pool = useMemo(() => {
    if (currentId === CLASSIC) return new Pool(classic);
    if (hosted) return new Pool(hostedState(hosted, draft, eventDoc, profiles));
    return new Pool(mergeState(defaultState(), { tournInfo: { pool: '', tournament: '', year: '', par: '72', course: '' } }));
  }, [currentId, classic, hosted, draft, eventDoc, profiles]);

  const profileForTeam = useMemo(() => {
    const byEmail = new Map((profiles || []).map((p) => [p.email.toLowerCase(), p]));
    return (team: string) => byEmail.get((pool.S.users[team]?.email || '').trim().toLowerCase());
  }, [profiles, pool]);

  const choices = useMemo<PoolChoice[]>(() => {
    const out: PoolChoice[] = [];
    if (classicTeam)
      out.push({
        id: CLASSIC,
        name: classic.tournInfo.pool || 'Pool Maxxing',
        detail: [classic.tournInfo.year, classic.tournInfo.tournament].filter(Boolean).join(' ') || 'Classic pool',
        hostedByMe: false,
      });
    for (const p of sortedPools)
      out.push({ id: p.id, name: p.name, detail: p.eventName + (p.status === 'done' ? ' · finished' : ''), hostedByMe: p.hostUid === readerUid });
    return out;
  }, [classicTeam, classic, sortedPools, readerUid]);

  const loaded = classicLoaded && myPools !== null;

  return (
    <PoolContext.Provider
      value={{
        pool,
        loaded,
        status,
        error,
        profiles,
        profileForTeam,
        choices,
        currentId,
        select,
        hosted,
        draft,
        eventDoc,
        myPools: sortedPools,
        classicTeam,
        classicAdmin,
      }}
    >
      {children}
    </PoolContext.Provider>
  );
}

export function usePool() {
  const ctx = useContext(PoolContext);
  if (!ctx) throw new Error('usePool must be used inside PoolProvider');
  return ctx;
}
