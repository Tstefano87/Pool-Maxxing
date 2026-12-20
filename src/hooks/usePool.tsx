import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { collection, doc, getDoc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SCORES_DOC, STATE_DOC } from '../lib/paths';
import { decodeKeysDeep } from '../lib/keys';
import { defaultState, mergeState } from '../domain/state';
import { Pool } from '../domain/pool';
import type { Live } from '../domain/types';
import type { Profile } from '../domain/profile';
import { teamForEmail } from '../domain/members';
import { hostedState, type DraftDoc, type EventDoc } from '../domain/hostedState';
import { EMAIL_UIDS, PROFILES } from '../lib/profiles';
import { EVENTS, fromDoc, POOL_DRAFTS, POOLS, type HostedPool } from '../lib/pools';
import { useFirebaseUser } from './useAuth';
import { useTournament } from './useTournaments';
import { leaderboardUrl, parseLeaderboard, type Leaderboard, type PlayerInfo } from '../domain/espn';
import type { DraftPrefs } from '../domain/draftRoom';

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
  /** Your profile plus those of people in your pools, as they load (null until yours has). */
  profiles: Profile[] | null;
  /** Also load these accounts' profiles (e.g. hosts of public pools you aren't in). */
  wantProfiles: (uids: string[]) => void;
  /** Profile of the pool player with this team name (by uid in hosted pools, by email in classic). */
  profileForTeam: (team: string) => Profile | undefined;
  /** Pools you can switch between. */
  choices: PoolChoice[];
  /** CLASSIC, a hosted pool's id, or null when you aren't in any pool. */
  currentId: string | null;
  select: (id: string) => void;
  /** The selected hosted pool, its draft and its event's shared data (null for classic). */
  hosted: HostedPool | null;
  draft: DraftDoc | null;
  /** Members' draft queues and auto-draft switches, by uid. */
  prefs: Record<string, DraftPrefs>;
  eventDoc: EventDoc | null;
  /** Live scores from ESPN for a hosted pool, fetched on open and on refresh (never saved). */
  scores: ScoreSync;
  /** Your hosted pools, live. */
  myPools: HostedPool[];
  /** Your team in the classic pool, and whether that team is an admin there. */
  classicTeam: string | null;
  classicAdmin: boolean;
};
export type ScoreSync = {
  /** False for the classic pool, or a tournament without an ESPN id. */
  available: boolean;
  refresh: () => void;
  busy: boolean;
  /** When the last fetch was tried. */
  triedAt: Date | null;
  error: string | null;
  players: Record<string, PlayerInfo>;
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
  // Your own profile, live (undefined until loaded, null if you have none yet), and a one-time
  // fetch of each other profile you need. Profiles can't be listed, only read one by one.
  const [own, setOwn] = useState<Profile | null | undefined>(undefined);
  const [cache, setCache] = useState<Record<string, Profile | null>>({});
  const [extra, setExtra] = useState<string[]>([]);
  const [emailUid, setEmailUid] = useState<Record<string, string | null>>({});
  const pending = useRef(new Set<string>());
  const [myPools, setMyPools] = useState<HostedPool[] | null>(null);
  const [draft, setDraft] = useState<DraftDoc | null>(null);
  const [eventDoc, setEventDoc] = useState<EventDoc | null>(null);
  const [stored, setStored] = useState<string | null>(() => localStorage.getItem(STORE_KEY));

  useEffect(() => {
    setRaw(null);
    setScores(null);
    setClassicLoaded(false);
    setError(null);
    setOwn(undefined);
    setCache({});
    setExtra([]);
    setEmailUid({});
    pending.current = new Set();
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
          const ps: Profile[] = j.profiles ?? [];
          setOwn(ps.find((p) => p.uid === readerUid) ?? null);
          setCache(Object.fromEntries(ps.map((p) => [p.uid, p])));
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
    // Only classic-pool members may read it; for everyone else it's simply absent.
    const notClassic = (e: Error & { code?: string }) => {
      if (e.code !== 'permission-denied') return onErr(e);
      setRaw(null);
      setClassicLoaded(true);
      setStatus('live');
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
        notClassic,
      ),
      onSnapshot(
        doc(db, ...SCORES_DOC),
        (snap) => setScores(snap.exists() ? (snap.data() as Scores) : null),
        (e: Error & { code?: string }) => (e.code === 'permission-denied' ? setScores(null) : onErr(e)),
      ),
      onSnapshot(doc(db, PROFILES, readerUid), (snap) => setOwn(snap.exists() ? (snap.data() as Profile) : null), onErr),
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
  const myEmail = (fbUser?.email || '').toLowerCase();

  // Publish email -> uid once per session, so classic-pool teams (keyed by email) find your profile.
  useEffect(() => {
    if (!readerUid || !myEmail || import.meta.env.VITE_MOCK_URL) return;
    const ref = doc(db, EMAIL_UIDS, myEmail);
    getDoc(ref)
      .then((s) => (s.data()?.uid === readerUid ? null : setDoc(ref, { uid: readerUid })))
      .catch((e) => console.error('[pool] email link', e));
  }, [readerUid, myEmail]);

  // Classic teams -> uids.
  const classicEmails = useMemo(
    () => [...new Set(Object.values(classic.users || {}).map((u) => (u?.email || '').trim().toLowerCase()).filter(Boolean))],
    [classic],
  );
  useEffect(() => {
    if (!readerUid) return;
    for (const em of classicEmails) {
      if (em in emailUid || pending.current.has('e:' + em)) continue;
      pending.current.add('e:' + em);
      if (em === myEmail) {
        setEmailUid((m) => ({ ...m, [em]: readerUid }));
        continue;
      }
      getDoc(doc(db, EMAIL_UIDS, em))
        .then((s) => setEmailUid((m) => ({ ...m, [em]: (s.data()?.uid as string) ?? null })))
        .catch(() => setEmailUid((m) => ({ ...m, [em]: null })));
    }
  }, [readerUid, classicEmails, emailUid, myEmail]);

  const wantProfiles = useCallback(
    (uids: string[]) => setExtra((x) => (uids.some((u) => !x.includes(u)) ? [...new Set([...x, ...uids])] : x)),
    [],
  );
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
  // Every member's queue and auto-draft switch: whoever has the draft room open makes auto picks.
  const [prefs, setPrefs] = useState<Record<string, DraftPrefs>>({});
  useEffect(() => {
    setPrefs({});
    if (!hostedId) return;
    return onSnapshot(
      collection(db, POOL_DRAFTS, hostedId, 'prefs'),
      (s) => setPrefs(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as DraftPrefs]))),
      (e) => console.error('[pool] prefs', e),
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

  // ESPN, straight from the browser: each person sees scores as of their own last refresh.
  const espnId = useTournament(eventId)?.espnId ?? null;
  const [espn, setEspn] = useState<{ espnId: string; at: Date; lb: Leaderboard | null } | null>(null);
  const [espnBusy, setEspnBusy] = useState(false);
  const [espnError, setEspnError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    if (!espnId) return;
    setEspnBusy(true);
    try {
      const r = await fetch(leaderboardUrl(espnId));
      if (!r.ok) throw new Error('ESPN ' + r.status);
      const lb = parseLeaderboard(await r.json());
      setEspn({ espnId, at: new Date(), lb });
      setEspnError(lb ? null : 'ESPN hasn’t posted the field yet');
    } catch (e) {
      console.error('[pool] espn', e);
      setEspn((x) => (x?.espnId === espnId ? { ...x, at: new Date() } : { espnId, at: new Date(), lb: null }));
      setEspnError('Couldn’t reach ESPN. Try again in a minute.');
    } finally {
      setEspnBusy(false);
    }
  }, [espnId]);
  useEffect(() => {
    setEspn(null);
    setEspnError(null);
    refresh();
  }, [refresh]);
  const lb = espn?.espnId === espnId ? espn.lb : null;
  const liveEvent = useMemo<EventDoc | null>(
    () =>
      lb
        ? { ...eventDoc, field: lb.field, liveScores: lb.liveScores, teeTimes: lb.teeTimes, par: lb.par, course: lb.course, lastScoreSync: espn!.at.toISOString() }
        : eventDoc,
    [lb, eventDoc, espn],
  );
  const scoreSync = useMemo<ScoreSync>(
    () => ({ available: !!espnId, refresh, busy: espnBusy, triedAt: espn?.espnId === espnId ? espn.at : null, error: espnError, players: lb?.players ?? {} }),
    [espnId, refresh, espnBusy, espn, espnError, lb],
  );

  // Fetch each profile you need once: people in your pools, classic teammates, and any asked for.
  const neededUids = useMemo(() => {
    const s = new Set<string>(extra);
    for (const p of myPools ?? []) p.memberUids.forEach((u) => s.add(u));
    draft?.order.forEach((u) => s.add(u));
    Object.values(emailUid).forEach((u) => u && s.add(u));
    if (readerUid) s.delete(readerUid);
    return [...s];
  }, [extra, myPools, draft, emailUid, readerUid]);
  useEffect(() => {
    if (!readerUid || import.meta.env.VITE_MOCK_URL) return;
    for (const u of neededUids) {
      if (u in cache || pending.current.has(u)) continue;
      pending.current.add(u);
      getDoc(doc(db, PROFILES, u))
        .then((s) => setCache((c) => ({ ...c, [u]: s.exists() ? (s.data() as Profile) : null })))
        .catch(() => setCache((c) => ({ ...c, [u]: null })));
    }
  }, [readerUid, neededUids, cache]);
  const profiles = useMemo(
    () =>
      own === undefined
        ? null
        : [own, ...Object.values(cache).filter((p) => p?.uid !== own?.uid)].filter((p): p is Profile => !!p),
    [own, cache],
  );

  const pool = useMemo(() => {
    if (currentId === CLASSIC) return new Pool(classic);
    if (hosted) return new Pool(hostedState(hosted, draft, liveEvent, profiles));
    return new Pool(mergeState(defaultState(), { tournInfo: { pool: '', tournament: '', year: '', par: '72', course: '' } }));
  }, [currentId, classic, hosted, draft, liveEvent, profiles]);

  const profileForTeam = useMemo(() => {
    const byUid = new Map((profiles || []).map((p) => [p.uid, p]));
    return (team: string) => {
      const u = pool.S.users[team];
      const uid = u?.uid ?? emailUid[(u?.email || '').trim().toLowerCase()];
      return uid ? byUid.get(uid) : undefined;
    };
  }, [profiles, pool, emailUid]);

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
        wantProfiles,
        profileForTeam,
        choices,
        currentId,
        select,
        hosted,
        draft,
        prefs,
        eventDoc: liveEvent,
        scores: scoreSync,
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
