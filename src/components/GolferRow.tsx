import { fmtScore, fmtThru, isPlayerWD, SORT_LAST } from '../domain/format';
import type { Pool } from '../domain/pool';
import { wcColor } from '../domain/colors';

/**
 * A golfer with position, score and round-by-round strokes. Substituted rounds for
 * missed-cut / WD golfers are marked with * (ported from legacy showTeamDetail cards).
 */
export function GolferRow({ pool, name, catIdx, counted }: { pool: Pool; name: string; catIdx: number; counted: boolean }) {
  const started = pool.tournamentStarted();
  const p = pool.gpd(name);
  const ps = pool.playerScore(name);
  const sub = pool.cutSubs();
  const minC = pool.par - 14;
  const wd = started && isPlayerWD(p);
  const out = !!p.cut || wd;
  const active = started && !out;

  const round = (raw: number | null | undefined, sval: number | null) => {
    if (!out) return { d: raw ? String(raw) : '—', c: 'var(--gray-l)' };
    if (raw != null && raw >= minC) return { d: String(raw), c: 'var(--gray-l)' };
    if (raw != null && raw < minC) return sval != null ? { d: sval + '*', c: 'var(--orange)' } : { d: 'WD', c: 'var(--orange)' };
    if (sval != null) return { d: sval + '*', c: 'var(--score-dn)' };
    return { d: '—', c: 'var(--gray-l)' };
  };
  const rounds = [round(p.r1, sub.r1), round(p.r2, sub.r2), round(p.r3, sub.r3), round(p.r4, sub.r4)];

  const thruInt = p.thru != null && !isNaN(parseInt(String(p.thru))) ? parseInt(String(p.thru)) : null;
  const thruNum = active && thruInt != null && thruInt >= 1 && thruInt < 18 ? thruInt : null;
  const thruDone = active && (p.thru === 'F' || thruInt === 18);
  const tt = active && !thruNum ? pool.teeTime(name) : null;

  let subPos: React.ReactNode = p.pos || '?';
  if (wd) {
    const r = p.r4 != null ? 4 : p.r3 != null ? 3 : p.r2 != null ? 2 : 1;
    subPos = <span className="text-orange">Withdrew in {['1st', '2nd', '3rd', '4th'][r - 1]} round</span>;
  } else if (p.cut) subPos = <span className="text-dn">Missed cut</span>;
  else if (thruNum) subPos = `${p.pos || '?'} · thru ${thruNum}`;
  else if (thruDone) subPos = `${p.pos || '?'} · F`;
  else if (tt) subPos = p.pos && p.pos !== '?' ? `${p.pos} · ${fmtThru(tt)}` : `Tee time ${fmtThru(tt)}`;
  else if (!started) subPos = pool.oddsFor(name) || 'Not started';

  const score = ps.total != null && ps.total < SORT_LAST ? fmtScore(ps.total) : '--';
  const scoreCol = ps.total != null && ps.total < SORT_LAST ? (ps.total < 0 ? 'var(--score-up)' : ps.total > 0 ? 'var(--score-dn)' : 'var(--cream)') : 'var(--cream)';
  const fill = wd ? 'rgba(224,144,32,.16)' : out ? 'rgba(210,43,43,.18)' : 'rgba(47,160,90,.18)';
  const outline = wd ? 'rgba(224,144,32,.25)' : out ? 'rgba(210,43,43,.25)' : 'rgba(47,160,90,.25)';
  const wc = catIdx >= 0 ? wcColor(pool.S.wcCategories, catIdx) : null;
  const wcLabel = catIdx >= 0 ? pool.S.wcCategories[catIdx]?.label : null;

  return (
    <div className="mb-1.5 flex overflow-hidden rounded-md border" style={{ borderColor: outline, opacity: started && !counted ? 0.4 : 1 }}>
      <div className="w-3 shrink-0" style={{ background: fill, borderRight: wc ? `2px solid ${wc.border}` : undefined }} />
      <div className="flex flex-1 items-center gap-2 bg-black/20 px-2.5 py-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[0.95rem] font-semibold">
            {name}
            {thruNum != null && <span className="text-[0.65rem] text-up"> ●</span>}
            {wcLabel && (
              <span className="ml-1.5 rounded border px-1 align-middle text-[0.6rem]" style={{ background: wc!.bg, borderColor: wc!.border }}>
                {wcLabel}
              </span>
            )}
          </div>
          <div className="text-xs text-gray-l">{subPos}</div>
        </div>
        <div className="text-right">
          <div className="font-mono text-base font-semibold" style={{ color: scoreCol }}>{score}</div>
          <div className="font-mono text-[0.67rem]">
            {rounds.map((r, i) => (
              <span key={i} style={{ color: r.c }}>{(i ? ' ' : '') + r.d}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Golfers on a team, counted ones first (ported from legacy showTeamDetail ordering). */
export function teamCards(pool: Pool, team: string) {
  const t = pool.S.teams[team];
  if (!t) return { counted: [], dropped: [] as { n: string; catIdx: number }[] };
  const cards = [
    ...t.picks.map((n) => ({ n, catIdx: -1 })),
    ...Object.entries(t.wc || {}).flatMap(([ci, ns]) => (ns || []).map((n) => ({ n, catIdx: parseInt(ci) }))),
  ];
  if (!pool.tournamentStarted()) return { counted: cards, dropped: [] };
  const set = pool.countedSet(team);
  const order = (a: { n: string }, b: { n: string }) => {
    const pa = pool.gpd(a.n), pb = pool.gpd(b.n);
    if (pa.cut && !pb.cut) return 1;
    if (!pa.cut && pb.cut) return -1;
    return (pool.playerScore(a.n).total ?? SORT_LAST) - (pool.playerScore(b.n).total ?? SORT_LAST);
  };
  return {
    counted: cards.filter((c) => set.has(c.n)).sort(order),
    dropped: cards.filter((c) => !set.has(c.n)).sort(order),
  };
}

export function NotCountingDivider() {
  return (
    <div className="my-2.5 flex items-center gap-2">
      <span className="font-mono text-[0.56rem] uppercase tracking-[1.2px] whitespace-nowrap text-gray-l">Not counting</span>
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}
