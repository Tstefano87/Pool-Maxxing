import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { rankLookup } from '../domain/draftRoom';

// rankings/owgr: the world top 500, one name per line, best first. A weekly GitHub Action
// (scripts/update-rankings.mjs) copies it from OWGR, which doesn't allow browser requests.
let loading: Promise<string[]> | null = null;
const load = () =>
  (loading ??= getDoc(doc(db, 'rankings', 'owgr'))
    .then((s) => String(s.data()?.names ?? '').split('\n').filter(Boolean))
    .catch((e) => {
      loading = null;
      throw e;
    }));

const none = rankLookup([]);

/** World rank by golfer name (null if unranked or not loaded yet). */
export function useRankings() {
  const [rankOf, setRankOf] = useState(() => none);
  useEffect(() => {
    let on = true;
    load().then((names) => on && setRankOf(() => rankLookup(names)), (e) => console.error('[rankings]', e));
    return () => {
      on = false;
    };
  }, []);
  return rankOf;
}
