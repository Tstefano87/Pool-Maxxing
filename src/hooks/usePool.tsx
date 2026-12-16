import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SCORES_DOC, STATE_DOC } from '../lib/paths';
import { decodeKeysDeep } from '../lib/keys';
import { defaultState, mergeState } from '../domain/state';
import { Pool } from '../domain/pool';
import type { Live } from '../domain/types';
import type { Profile } from '../domain/profile';
import { PROFILES } from '../lib/profiles';
import { useFirebaseUser } from './useAuth';

type Status = 'idle' | 'connecting' | 'live' | 'offline' | 'error';
type PoolValue = {
  pool: Pool;
  loaded: boolean;
  status: Status;
  error: string | null;
  /** Every account's profile, once loaded (null until then). */
  profiles: Profile[] | null;
  /** Profile of the pool player with this team name, matched by email. */
  profileForTeam: (team: string) => Profile | undefined;
};
type Scores = { liveScores?: Record<string, Live>; lastScoreSync?: any } | null;

const PoolContext = createContext<PoolValue | null>(null);

/**
 * Subscribes to the Firestore docs golfpool/state and golfpool/scores and exposes a Pool snapshot to the tree.
 * firestore.rules only allow verified, signed-in users to read, so nothing is subscribed
 * until there is one; everything is dropped again on sign-out.
 */
export function PoolProvider({ children }: { children: ReactNode }) {
  const { fbUser } = useFirebaseUser();
  const readerUid = fbUser?.emailVerified ? fbUser.uid : null;

  const [raw, setRaw] = useState<Record<string, any> | null>(null);
  const [scores, setScores] = useState<Scores>(null);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Profile[] | null>(null);

  useEffect(() => {
    setRaw(null);
    setScores(null);
    setLoaded(false);
    setError(null);
    setProfiles(null);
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
          setLoaded(true);
          setStatus('live');
          setProfiles(j.profiles ?? []);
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
    const offState = onSnapshot(
      doc(db, ...STATE_DOC),
      { includeMetadataChanges: true },
      (snap) => {
        setRaw(snap.exists() ? snap.data() : null);
        setLoaded(true);
        setStatus(snap.metadata.fromCache ? 'offline' : 'live');
      },
      onErr,
    );
    const offScores = onSnapshot(
      doc(db, ...SCORES_DOC),
      (snap) => setScores(snap.exists() ? (snap.data() as Scores) : null),
      onErr,
    );
    const offProfiles = onSnapshot(
      collection(db, PROFILES),
      (snap) => setProfiles(snap.docs.map((d) => d.data() as Profile)),
      onErr,
    );
    return () => {
      offState();
      offScores();
      offProfiles();
    };
  }, [readerUid]);

  const pool = useMemo(() => {
    const S = mergeState(defaultState(), raw);
    S.liveScores = scores?.liveScores ?? {};
    S.lastScoreSync = scores?.lastScoreSync ?? null;
    return new Pool(S);
  }, [raw, scores]);

  const profileForTeam = useMemo(() => {
    const byEmail = new Map((profiles || []).map((p) => [p.email.toLowerCase(), p]));
    return (team: string) => byEmail.get((pool.S.users[team]?.email || '').trim().toLowerCase());
  }, [profiles, pool]);

  return (
    <PoolContext.Provider value={{ pool, loaded, status, error, profiles, profileForTeam }}>{children}</PoolContext.Provider>
  );
}

export function usePool() {
  const ctx = useContext(PoolContext);
  if (!ctx) throw new Error('usePool must be used inside PoolProvider');
  return ctx;
}
