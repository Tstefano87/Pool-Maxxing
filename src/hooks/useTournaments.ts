import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { TourEvent } from '../domain/tournaments';

export const TOURNAMENTS = 'tournaments';

// Read once per visit and shared: the schedule changes a few times a year.
let loading: Promise<TourEvent[]> | null = null;
const load = () =>
  (loading ??= getDocs(collection(db, TOURNAMENTS))
    .then((s) => s.docs.map((d) => ({ ...d.data(), id: d.id }) as TourEvent))
    .catch((e) => {
      loading = null;
      throw e;
    }));

/** Every tournament, or null while loading (or while `enabled` is false: reads need a signed-in account). */
export function useTournaments(enabled = true): TourEvent[] | null {
  const [list, setList] = useState<TourEvent[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let on = true;
    load().then((l) => on && setList(l), (e) => console.error('[tournaments]', e));
    return () => {
      on = false;
    };
  }, [enabled]);
  return list;
}

export const useTournament = (id: string | null | undefined) => useTournaments(!!id)?.find((e) => e.id === id) ?? null;
