import { useEffect, useState } from 'react';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { usePool } from '../hooks/usePool';

// ESPN's leaderboard updates about once a minute; pressing faster only adds load to an unofficial API.
const COOLDOWN_MS = 60_000;
const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Fetches the hosted pool's tournament from ESPN. Hidden for pools without an ESPN event. */
export function ScoreRefresh() {
  const { scores } = usePool();
  const [now, setNow] = useState(() => Date.now());
  const wait = scores.triedAt ? COOLDOWN_MS - (now - scores.triedAt.getTime()) : 0;
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setNow(Date.now()), Math.min(wait, 1000));
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => setNow(Date.now()), [scores.triedAt]);

  if (!scores.available) return null;
  return (
    <div className="flex items-center gap-3">
      <span className={'text-sm ' + (scores.error ? 'text-red-l' : 'text-gray-l')} aria-live="polite">
        {scores.error ?? (scores.triedAt ? 'Updated ' + time(scores.triedAt) : '')}
      </span>
      <button className="btn-ghost" onClick={scores.refresh} disabled={scores.busy || wait > 0} title={wait > 0 ? `Available in ${Math.ceil(wait / 1000)}s` : undefined}>
        <RefreshRounded fontSize="small" className={scores.busy ? 'animate-spin' : ''} />
        {scores.busy ? 'Refreshing' : wait > 0 ? `Refresh in ${Math.ceil(wait / 1000)}s` : 'Refresh scores'}
      </button>
    </div>
  );
}
