import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { Loading } from '../components/guards';
import { useEvent, useProfiles } from '../scoreboard/hooks';
import { TEAM_COLORS } from '../scoreboard/Boards';
import { pts, ryderPoints, SESSION_KINDS, skins, teamBoard, teamMatches } from '../scoreboard/formats';
import { strokeShape } from '../scoreboard/Leaderboard';
import { cardLine, FORMATS, leaderboard, matches, rank, toPar, type Card } from '../scoreboard/scoring';

// Full-screen leaderboard for a TV: no app frame or controls. Sizes are in vh so it fills any
// screen. A field longer than one screen pages through on its own. Double-click for full screen.
const ROWS = 8;
const MATCHES = 8;
const STEP_MS = 5_000; // each set of holes shows this long; a page shows all its sets
const HOLE_SET = 6; // holes on screen at once on an 18-hole course (9 holes show all at once)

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

/** Opened from the tournament page: full screen until Esc, then back to `exitTo`. */
export type ScoreboardState = { exitTo: string };

/** Leaves the board when full screen ends (Esc), or on Esc where full screen isn't available. */
function useExitOnEsc(exitTo: string | undefined) {
  const navigate = useNavigate();
  const [hint, setHint] = useState(!!exitTo);
  useEffect(() => {
    if (!exitTo) return;
    const leave = () => navigate(exitTo, { replace: true });
    const onChange = () => !document.fullscreenElement && leave();
    const onKey = (k: KeyboardEvent) => k.key === 'Escape' && !document.fullscreenElement && leave();
    const t = setTimeout(() => setHint(false), 3000);
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKey);
    };
  }, [exitTo, navigate]);
  return hint;
}

export default function ScoreboardPage() {
  const { id } = useParams();
  const hint = useExitOnEsc((useLocation().state as ScoreboardState | null)?.exitTo);
  const { event: e, cards } = useEvent(id);
  const names = useProfiles(e ? e.memberUids : []);
  useWakeLock();
  if (e === undefined) return <Loading label="Loading the scoreboard…" />;
  if (!e) return <div className="flex h-dvh items-center justify-center bg-bg text-[3vh] text-gray-l">This tournament isn't available. It may be private or deleted.</div>;
  return (
    <>
      <ScoreboardView e={e} cards={cards} name={names.name} />
      <p aria-live="polite" className={'pointer-events-none fixed top-[4vh] left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-[2vw] py-[1vh] text-[2.2vh] text-white transition-opacity duration-500 ' + (hint ? 'opacity-100' : 'opacity-0')}>
        Press <kbd className="rounded border border-white/40 px-[0.5vw] font-sans">Esc</kbd> to exit full screen
      </p>
    </>
  );
}

/** One row of the TV table: a golfer or a team, with a score per hole. */
type Row = { key: string; pos: string; name: string; sub?: string; score: string; under: boolean; thru: string; holes: (number | null)[]; won?: boolean[]; total: string };
type Versus = { key: string; a: string; b: string; label: string; up: number; done: boolean; title?: string };
/** What one screen shows; long fields page through several. */
type Screen = { kind: 'table'; rows: Row[]; scoreLabel: string; nameLabel: string; parTimes: number } | { kind: 'versus'; items: Versus[] } | { kind: 'empty'; text: string };

const chunk = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const thruText = (thru: number, n: number) => (thru === n ? 'F' : thru ? String(thru) : '');

function screensFor(e: Ev, cards: Record<string, Card>, name: (u: string) => string): Screen[] {
  const c = e.course;
  const n = c.par.length;
  const all: Card[] = e.memberUids.map((u) => cards[u] ?? { uid: u, index: null, strokes: Array(n).fill(0) });
  const byUid = Object.fromEntries(all.map((x) => [x.uid, x]));
  const tables = (rows: Row[], scoreLabel: string, nameLabel = 'Golfer', parTimes = 1): Screen[] => chunk(rows, ROWS).map((rs) => ({ kind: 'table', rows: rs, scoreLabel, nameLabel, parTimes }));
  const versus = (items: Versus[]): Screen[] => chunk(items, MATCHES).map((xs) => ({ kind: 'versus', items: xs }));
  if (!e.memberUids.length) return [{ kind: 'empty', text: 'Waiting for golfers to join' }];

  if (e.format === 'ryder') {
    const r = e.ryder;
    if (!r?.matches.length) return [{ kind: 'empty', text: 'Matches appear once the host sets them' }];
    const p = ryderPoints(r, cards, c, e.handicaps);
    const side = (uids: string[]) => uids.map(name).join(' & ') || '—';
    return versus(p.results.map(({ m, s }) => {
      const sess = r.sessions.find((x) => x.id === m.session);
      return { key: m.id, a: side(m.a), b: side(m.b), label: s.label, up: s.up, done: s.done, title: sess ? sess.name + ' · ' + SESSION_KINDS[sess.kind].label : '' };
    }));
  }
  if (e.format === 'match') {
    const ms = matches(e.groups, byUid, c, e.handicaps).map((m) => ({ key: m.a + m.b, a: name(m.a), b: name(m.b), label: m.label, up: m.up, done: m.done }));
    return ms.length ? versus(ms) : [{ kind: 'empty', text: 'Matches appear once the host makes groups' }];
  }
  if (e.format === 'bestball' || e.format === 'scramble') {
    const count = e.format === 'bestball' ? e.opts.best : 1;
    const rows = teamBoard(e.format, e.groups, cards, c, e.handicaps, count).map((r) => ({
      key: r.id, pos: r.pos, name: r.name, sub: r.uids.map(name).join(', '), score: r.thru ? toPar(r.toPar) : '', under: r.thru > 0 && r.toPar < 0,
      thru: thruText(r.thru, n), holes: r.holes, total: r.thru ? String(r.total) : '',
    }));
    if (!rows.length) return [{ kind: 'empty', text: 'Teams appear once the host makes them' }];
    const ms = e.opts.h2h ? teamMatches(e.format, e.groups, cards, c, e.handicaps, count).map((m) => ({ key: m.a.id, a: m.a.name, b: m.b.name, label: m.label, up: m.up, done: m.done })) : [];
    return [...tables(rows, e.handicaps ? 'Net' : 'Par', 'Team', count), ...versus(ms)];
  }
  if (e.format === 'skins') {
    const sk = skins(all, c, e.handicaps, e.opts.carry);
    const rows = rank(all.map((x) => ({ x, thru: cardLine(x, c, false).thru, won: sk.won[x.uid] ?? 0 })), (r) => -r.won, (r) => r.thru).map((r) => ({
      key: r.x.uid, pos: r.pos, name: name(r.x.uid), score: String(r.won), under: false, thru: thruText(r.thru, n),
      holes: r.x.strokes.map((v) => v || null), won: c.par.map((_, i) => sk.holes[i]?.winner === r.x.uid), total: r.thru ? String(cardLine(r.x, c, false).gross) : '',
    }));
    return tables(rows, 'Skins');
  }
  const points = e.format === 'stableford';
  const rows = leaderboard(e.format, all, c, e.handicaps).map((r) => {
    const tp = e.handicaps ? r.netToPar : r.grossToPar;
    return {
      key: r.uid, pos: r.pos, name: name(r.uid), score: points ? String(r.points) : r.thru ? toPar(tp) : '', under: !points && r.thru > 0 && tp < 0,
      thru: thruText(r.thru, n), holes: byUid[r.uid].strokes.map((v) => v || null), total: r.gross ? String(r.gross) : '',
    };
  });
  return tables(rows, points ? 'Pts' : e.handicaps ? 'Net' : 'Par');
}

export function ScoreboardView({ e, cards, name }: { e: Ev; cards: Record<string, Card>; name: (u: string) => string }) {
  const now = useClock();
  const [tick, setTick] = useState(0);
  const screens = screensFor(e, cards, name);
  const count = screens.length;
  const holes = e.course.par.length;
  const per = holes <= 9 ? holes : HOLE_SET;
  const sets = Math.ceil(holes / per);
  // One clock drives both: the hole sets flip every step, and the page turns after its last set.
  const steps = count * sets;
  useEffect(() => {
    if (steps <= 1) return setTick(0);
    const t = setInterval(() => setTick((x) => (x + 1) % steps), STEP_MS);
    return () => clearInterval(t);
  }, [steps]);
  const step = Math.min(tick, steps - 1);
  const page = Math.floor(step / sets);
  const from = (step % sets) * per;

  const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  const c = e.course;
  const screen = screens[page];
  const cup = e.format === 'ryder' && e.ryder?.matches.length ? ryderPoints(e.ryder, cards, c, e.handicaps) : null;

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

      {cup && e.ryder && (
        <div className="grid h-[14vh] shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-line">
          {([0, 1] as const).map((k) => (
            <div key={k} className={'flex h-full items-center gap-[2vw] px-[3vw] text-white ' + (k ? 'order-3 flex-row-reverse' : '')} style={{ background: TEAM_COLORS[k] }}>
              <span className="min-w-0 flex-1 truncate font-display text-[5vh]" style={{ textAlign: k ? 'right' : 'left' }}>{e.ryder!.teams[k]}</span>
              <span className="font-display text-[9vh] leading-none tabular-nums">{pts(cup.points[k])}</span>
            </div>
          ))}
          <div className="order-2 px-[2vw] text-center text-[2.2vh] text-gray-l">
            <p>{pts(cup.toWin)} to win</p>
            {(cup.projected[0] !== cup.points[0] || cup.projected[1] !== cup.points[1]) && <p className="tabular-nums">Projected {pts(cup.projected[0])}–{pts(cup.projected[1])}</p>}
          </div>
        </div>
      )}

      <main className="min-h-0 flex-1 px-[2vw] pt-[1.5vh]">
        {screen.kind === 'empty' && <p className="pt-[20vh] text-center text-[4vh] text-gray-l">{screen.text}</p>}
        {screen.kind === 'table' && <Table e={e} s={screen} from={from} to={Math.min(holes, from + per)} />}
        {screen.kind === 'versus' && <VersusList items={screen.items} ryder={!!cup} />}
      </main>

      <footer className="flex h-[4vh] shrink-0 items-center justify-between px-[2vw] text-[1.8vh] text-gray-l">
        <span>Scores update live as golfers enter them</span>
        <span className="tabular-nums">
          {[screen.kind === 'table' && sets > 1 && `Holes ${from + 1}–${Math.min(holes, from + per)}`, count > 1 && `Page ${page + 1} of ${count}`].filter(Boolean).join('  ·  ')}
        </span>
      </footer>
    </div>
  );
}

function Table({ e, s, from, to }: { e: Ev; s: Extract<Screen, { kind: 'table' }>; from: number; to: number }) {
  const c = e.course;
  const shown = c.par.slice(from, to).map((p, k) => ({ i: from + k, par: p * s.parTimes }));
  const turn = (i: number) => (c.par.length === 18 && i === 9 && i !== from ? ' border-l border-line' : '');
  const team = s.rows.some((r) => r.sub);
  // Sizes are in em off one font size, scaled so the rows fill the ~78vh under the header.
  const rowH = team ? 7.5 : 6.3;
  const z = Math.min(2, 78 / (5 + s.rows.length * rowH));
  // Hole cells are keyed by hole, so a new set remounts them and replays the flip, one row after another.
  const flip = 'motion-safe:animate-[hole-flip_450ms_ease-out_both] ';
  const delay = (row: number) => ({ animationDelay: row * 60 + 'ms' });
  return (
    <table className="w-full table-fixed tabular-nums [&_td]:py-0" style={{ fontSize: 2.6 * z + 'vh' }}>
      <colgroup>
        <col className="w-[5vw]" />
        <col className="w-[24vw]" />
        <col className="w-[8vw]" />
        <col className="w-[6vw]" />
        {shown.map(({ i }) => <col key={i} />)}
        <col className="w-[7vw]" />
      </colgroup>
      <thead>
        <tr className="text-[0.75em] text-gray-l [&>th]:px-[0.3vw] [&>th]:py-0 [&>th]:text-[1em] [&>th]:font-medium" style={{ height: 6 * z + 'vh' }}>
          <th className="text-left">Pos</th>
          <th className="text-left">{s.nameLabel}</th>
          <th className="text-center">{s.scoreLabel}</th>
          <th className="text-center">Thru</th>
          {shown.map(({ i, par }) => (
            <th key={i} className={'text-center' + turn(i)}>
              <span className={flip + 'block'}>
                <span className="block text-cream">{i + 1}</span>
                <span className="block text-[0.8em] text-gray">Par {par}</span>
              </span>
            </th>
          ))}
          <th className="text-center">Tot</th>
        </tr>
      </thead>
      <tbody>
        {s.rows.map((r, k) => (
          <tr key={r.key} className={'border-t border-line ' + (k % 2 ? 'bg-tint' : '')} style={{ height: rowH * z + 'vh' }}>
            <td className="text-gray-l">{r.pos}</td>
            <td className="pr-[1vw]">
              <span className="block truncate font-semibold">{r.name}</span>
              {r.sub && <span className="line-clamp-2 text-[0.7em] leading-snug text-gray-l">{r.sub}</span>}
            </td>
            <td className={'text-center text-[1.3em] font-bold ' + (r.under ? 'text-up' : '')}>{r.score}</td>
            <td className="text-center text-gray-l">{r.thru}</td>
            {shown.map(({ i, par }) => {
              const v = r.holes[i];
              return (
                <td key={i} className={'px-[0.3vw] text-center' + turn(i)}>
                  {v != null && (
                    <span style={delay(k + 1)} className={flip + 'inline-flex size-[1.6em] items-center justify-center ' + (r.won?.[i] ? 'rounded-[0.6vh] bg-gold font-bold text-white' : strokeShape(v, par))}>{v}</span>
                  )}
                </td>
              );
            })}
            <td className="text-center font-semibold">{r.total}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function VersusList({ items, ryder }: { items: Versus[]; ryder: boolean }) {
  const lead = (up: number) => (up > 0 ? 0 : up < 0 ? 1 : null);
  return (
    <div className="grid grid-cols-2 gap-[1.6vh] pt-[0.5vh]">
      {items.map((m) => {
        const k = lead(m.up);
        const badge = ryder && k != null ? { background: TEAM_COLORS[k], color: '#fff' } : undefined;
        return (
          <div key={m.key} className={'flex flex-col justify-center rounded-[1vh] border border-line bg-bg2 px-[2vw] ' + (ryder ? 'h-[13vh]' : 'h-[17vh]')}>
            {m.title && <p className="mb-[0.6vh] truncate text-[1.8vh] text-gray-l">{m.title}</p>}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-[1.5vw] text-[3vh]">
              <span className={'truncate ' + (m.up > 0 ? 'font-bold' : 'text-gray-l')}>{m.a}</span>
              <span style={badge} className={'rounded-[0.8vh] px-[1.5vw] py-[0.8vh] text-center text-[2.8vh] font-bold tabular-nums ' + (badge ? '' : m.done ? 'bg-green text-white' : 'bg-bg3')}>{m.label}</span>
              <span className={'truncate text-right ' + (m.up < 0 ? 'font-bold' : 'text-gray-l')}>{m.b}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
