import { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { PROFILES } from '../lib/profiles';
import { fullName, type Profile } from '../domain/profile';
import { watchEvent, type EventDoc } from './events';
import type { Card } from './scoring';

/** A tournament and its cards, live. event is undefined while loading, null if missing or hidden. */
export function useEvent(id: string | undefined) {
  const [event, setEvent] = useState<EventDoc | null | undefined>(undefined);
  const [cards, setCards] = useState<Record<string, Card>>({});
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    setEvent(undefined);
    setCards({});
    setError(null);
    if (!id) return;
    return watchEvent(id, {
      event: setEvent,
      cards: setCards,
      error: (e) => {
        console.error('[event]', e);
        setError(e);
        setEvent(null);
      },
    });
  }, [id]);
  return { event, cards, error };
}

// Profiles are read one at a time (they can't be listed); keep each for the session.
const cache = new Map<string, Promise<Profile | null>>();
const loadProfile = (uid: string) => {
  if (!cache.has(uid))
    cache.set(uid, getDoc(doc(db, PROFILES, uid)).then((s) => (s.exists() ? (s.data() as Profile) : null), () => {
      cache.delete(uid); // couldn't read it (no signal?): try again next time
      return null;
    }));
  return cache.get(uid)!;
};

/** Profiles for these accounts, by uid, filled in as they load. */
export function useProfiles(uids: string[]) {
  const [byUid, setByUid] = useState<Record<string, Profile | null>>({});
  const key = [...new Set(uids)].sort().join(',');
  useEffect(() => {
    let on = true;
    for (const u of key ? key.split(',') : []) loadProfile(u).then((p) => on && setByUid((m) => (m[u] === p ? m : { ...m, [u]: p })));
    return () => {
      on = false;
    };
  }, [key]);
  return useMemo(() => {
    const name = (uid: string) => {
      const p = byUid[uid];
      return p ? fullName(p) || '@' + p.username : p === null ? 'Former golfer' : '…';
    };
    return { byUid, name };
  }, [byUid]);
}
