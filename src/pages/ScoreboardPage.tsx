import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Loading } from '../components/guards';
import { useEvent, useProfiles } from '../scoreboard/hooks';
import { strokeShape } from '../scoreboard/Leaderboard';
import { leaderboard, matches, toPar, type Card } from '../scoreboard/scoring';
import { FORMATS } from '../scoreboard/scoring';

// Full-screen leaderboard for a TV: no app frame or controls. Sizes are in vh so it fills any
// screen. A field longer than one screen pages through on its own. Double-click for full screen.
const ROWS = 12;
const PAGE_MS = 12_000;

/** Keeps the screen awake where the browser allows it (TV browsers and laptops otherwise dim). */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const take = () => (navigator as any).wakeLock?.request('screen').then((l: typeof lock) => (lock = l)).catch(() => {});
    take();
    const again = () => document.visibilityState === 'visible' && take();
    document.addEventListener('visibilitychange', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
      lock?.release().catch(() => {});
    };
  }, []);
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

type Ev = NonNullable<ReturnType<typeof useEvent>['event']>;

export default function ScoreboardPage() {
  const { id } = useParams();
  const { event: e, cards } = useEvent(id);
  const names = useProfiles(e ? e.memberUids : []);
  useWakeLock();
  if (e === undefined) return <Loading label="Loading the scoreboard…" />;
  if (!e) return <div className="flex h-dvh items-center justify-center bg-bg text-[3vh] text-gray-l">This tournament isn't available. It may be private or deleted.</div>;
  return <ScoreboardView e={e} cards={cards} name={names.name} />;
}

export function ScoreboardView({ e, cards, name }: { e: Ev; cards: Record<string, Card>; name: (u: string) => string }) {
  const now = useClock();
  const [page, setPage] = useState(0);

  const count = e.format === 'match' ? Math.ceil(e.groups.reduce((n, g) => n + Math.floor(g.uids.length / 2), 0) / 8) : Math.ceil(e.memberUids.length / ROWS);
  useEffect(() => {
    if (count <= 1) return setPage(0);
    const t = setInterval(() => setPage((p) => (p + 1) % count), PAGE_MS);
    return () => clearInterval(t);
  }, [count]);

  const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

  const c = e.course;
  const n = c.par.length;
  const all: Card[] = e.memberUids.map((u) => cards[u] ?? { uid: u, index: null, strokes: Array(n).fill(0) });
  const p = Math.min(page, Math.max(0, count - 1));

  return (
    <div className="flex h-dvh cursor-none flex-col overflow-hidden bg-bg text-cream select-none" onDoubleClick={fullScreen}>
      <header className="flex h-[13vh] shrink-0 items-center gap-[2vw] bg-green px-[2.5vw] text-white">
        <img src="/logo-on-dark.png" alt="" className="h-[8vh] w-auto" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[5.5vh] leading-none">{e.name}</h1>
          <p className="mt-[0.8vh] truncate text-[2.2vh] text-white/75">
            {[c.name + (c.tee ? ', ' + c.tee + ' tees' : ''), FORMATS[e.format].label + (e.handicaps ? ' (net)' : ''), 'Par ' + c.par.reduce((a, b) => a + b, 0)].join('  ·  ')}
          </p>
        </div>
        <div className="text-right">
          <p className={'text-[2.6vh] font-semibold ' + (e.status === 'live' ? 'text-yellow' : 'text-white/80')}>
            {e.status === 'live' ? '● Live' : e.status === 'done' ? 'Final' : 'Starts ' + e.startsAt.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}
          </p>
          <p className="text-[2.2vh] tabular-nums text-white/70">{now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</p>
        </div>
      </header>

      <main className="min-h-0 flex-1 px-[2vw] pt-[1.5vh]">
        {!e.memberUids.length ? (
          <p className="pt-[20vh] text-center text-[4vh] text-gray-l">Waiting for golfers to join</p>
        ) : e.format === 'match' ? (
          <Matches e={e} all={all} name={name} page={p} />
        ) : (
          <Board e={e} all={all} name={name} page={p} />
        )}
      </main>

      <footer className="flex h-[4vh] shrink-0 items-center justify-between px-[2vw] text-[1.8vh] text-gray-l">
        <span>Scores update live as golfers enter them</span>
        {count > 1 && <span className="tabular-nums">Page {p + 1} of {count}</span>}
      </footer>
    </div>
  );
}

function Board({ e, all, name, page }: { e: Ev; all: Card[]; name: (u: string) => string; page: number }) {
  const c = e.course;
  const n = c.par.length;
  const points = e.format === 'stableford';
  const rows = leaderboard(e.format, all, c, e.handicaps).slice(page * ROWS, page * ROWS + ROWS);
  const byUid = Object.fromEntries(all.map((x) => [x.uid, x]));
  const cell = 'px-[0.3vw] text-center';
  return (
    <table className="w-full table-fixed text-[2.6vh] tabular-nums">
      <colgroup>
        <col className="w-[5vw]" />
        <col className="w-[20vw]" />
        <col className="w-[7vw]" />
        <col className="w-[5vw]" />
        {c.par.map((_, i) => <col key={i} />)}
        <col className="w-[5vw]" />
      </colgroup>
      <thead>
        <tr className="h-[5vh] text-[2.2vh] text-gray-l">
          <th className="text-left font-medium">Pos</th>
          <th className="text-left font-medium">Golfer</th>
          <th className="text-center font-medium">{points ? 'Pts' : e.handicaps ? 'Net' : 'Par'}</th>
          <th className="text-center font-medium">Thru</th>
          {c.par.map((p, i) => (
            <th key={i} className={cell + ' font-medium ' + (n === 18 && i === 9 ? 'border-l border-line' : '')}>
              <span className="block">{i + 1}</span>
              <span className="block text-[1.7vh] text-gray">{p}</span>
            </th>
          ))}
          <th className="text-center font-medium">Tot</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, k) => {
          const score = points ? String(r.points) : r.thru ? toPar(e.handicaps ? r.netToPar : r.grossToPar) : '';
          const under = !points && r.thru > 0 && (e.handicaps ? r.netToPar : r.grossToPar) < 0;
          return (
            <tr key={r.uid} className={'h-[6.3vh] border-t border-line ' + (k % 2 ? 'bg-tint' : '')}>
              <td className="text-gray-l">{r.pos}</td>
              <td className="truncate pr-[1vw] font-semibold">{name(r.uid)}</td>
              <td className={'text-center text-[3.2vh] font-bold ' + (under ? 'text-up' : '')}>{score}</td>
              <td className="text-center text-gray-l">{r.thru === n ? 'F' : r.thru || ''}</td>
              {c.par.map((p, i) => {
                const s = byUid[r.uid].strokes[i] || 0;
                return (
                  <td key={i} className={cell + (n === 18 && i === 9 ? ' border-l border-line' : '')}>
                    {s > 0 && <span className={'inline-flex h-[4vh] w-[4vh] items-center justify-center ' + strokeShape(s, p)}>{s}</span>}
                  </td>
                );
              })}
              <td className="text-center font-semibold">{r.gross || ''}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Matches({ e, all, name, page }: { e: Ev; all: Card[]; name: (u: string) => string; page: number }) {
  const ms = matches(e.groups, Object.fromEntries(all.map((x) => [x.uid, x])), e.course, e.handicaps).slice(page * 8, page * 8 + 8);
  if (!ms.length) return <p className="pt-[20vh] text-center text-[4vh] text-gray-l">Matches appear once the host makes groups</p>;
  return (
    <div className="grid grid-cols-2 gap-[2vh] pt-[1vh]">
      {ms.map((m) => (
        <div key={m.a + m.b} className="grid h-[17vh] grid-cols-[1fr_auto_1fr] items-center gap-[1.5vw] rounded-[1vh] border border-line bg-bg2 px-[2vw] text-[3.2vh]">
          <span className={'truncate ' + (m.up > 0 ? 'font-bold' : 'text-gray-l')}>{name(m.a)}</span>
          <span className={'rounded-[0.8vh] px-[1.5vw] py-[1vh] text-center text-[3vh] font-bold tabular-nums ' + (m.done ? 'bg-green text-white' : 'bg-bg3')}>{m.label}</span>
          <span className={'truncate text-right ' + (m.up < 0 ? 'font-bold' : 'text-gray-l')}>{name(m.b)}</span>
        </div>
      ))}
    </div>
  );
}
