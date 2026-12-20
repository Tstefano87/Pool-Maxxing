import { useMemo, useState } from 'react';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import { PageHeader } from '../components/AppShell';
import { ScoreRefresh } from '../components/ScoreRefresh';
import { EmptySlot, GolferChip } from '../components/GolferChip';
import { TeamDetailModal } from '../components/TeamDetailModal';
import { usePool } from '../hooks/usePool';
import { fmtBonus, type Pool, type RankedTeam } from '../domain/pool';
import { money, SORT_LAST, isPlayerWD } from '../domain/format';
import { wcColor } from '../domain/colors';
import { Avatar } from '../components/Avatar';

const PODIUM = [
  { label: '1st', color: 'var(--gold)', bg: 'color-mix(in srgb, var(--gold) 10%, transparent)', bd: 'color-mix(in srgb, var(--gold) 35%, transparent)' },
  { label: '2nd', color: '#c4c4c4', bg: 'rgba(220,220,220,.07)', bd: 'rgba(220,220,220,.3)' },
  { label: '3rd', color: '#d48d52', bg: 'rgba(212,141,82,.08)', bd: 'rgba(212,141,82,.35)' },
];

function useChips(pool: Pool) {
  const S = pool.S;
  const teamSize = S.scoring.teamSize || 6;
  const started = pool.tournamentStarted();
  const et = pool.exactaTrifecta();
  const etPlayers = et.trifectaPlayers.length ? et.trifectaPlayers : et.exactaPlayers;
  const etColor = et.trifectaPlayers.length ? '#e22e85' : et.exactaPlayers.length ? '#b0bec5' : '';
  const dpo: Record<string, number> = {};
  (S.draftPickOrder || []).forEach((n, i) => (dpo[n] = i));
  const tier = (n: string) => {
    const g = pool.gpd(n);
    return isPlayerWD(g) ? 2 : g.cut ? 1 : 0;
  };

  return (name: string, hasPicks: boolean) => {
    if (!hasPicks) return Array.from({ length: teamSize }, (_, i) => <EmptySlot key={i} n={i + 1} />);
    const all = pool.teamAllPicks(name);
    const wcMap = new Map<string, number>();
    Object.entries(S.teams[name]?.wc || {}).forEach(([ci, ns]) => (ns || []).forEach((n) => wcMap.set(n, parseInt(ci))));
    const sorted = [...all].sort((a, b) => {
      if (!started) return (dpo[a] ?? SORT_LAST) - (dpo[b] ?? SORT_LAST);
      return tier(a) - tier(b) || (pool.playerScore(a).total ?? SORT_LAST) - (pool.playerScore(b).total ?? SORT_LAST);
    });
    const counted = started ? pool.countedSet(name) : new Set(all);
    const chips = sorted.map((p) => (
      <GolferChip
        key={p}
        pool={pool}
        name={p}
        counted={counted.has(p)}
        wcIdx={wcMap.has(p) ? wcMap.get(p)! : (pool.playerWcCats(p)[0] ?? -1)}
        highlight={etColor && etPlayers.includes(p) ? etColor : undefined}
      />
    ));
    for (let k = all.length + 1; k <= teamSize; k++) chips.push(<EmptySlot key={'e' + k} n={k} />);
    return chips;
  };
}

export default function StandingsPage() {
  const { pool } = usePool();
  const S = pool.S;
  const [view, setView] = useState<'score' | 'strokes'>('score');
  const [detail, setDetail] = useState<string | null>(null);
  const chipsFor = useChips(pool);
  const ranked = useMemo(() => pool.rankedTeams(), [pool]);
  const placings = useMemo(() => pool.placings(ranked), [pool, ranked]);

  const strokeMode = S.scoring.mode === 'stroke';
  const showPay = S.payouts.showColumn !== false;
  const showBonus = pool.hasBonus();
  const started = pool.tournamentStarted();
  const ti = S.tournInfo;
  const teamSize = S.scoring.teamSize || 6;
  const sc = S.scoring.scoresCount || 'all';
  const wcOn = (S.wcCategories || []).filter((c) => c.enabled !== false);
  const preTourn = S.draftLocked && !started && !Object.keys(S.teeTimes || {}).length;
  const rules =
    pool.modeLabel() +
    ` · ${teamSize} picks, ${sc === 'all' ? 'all count' : 'best ' + sc + ' count'}` +
    (wcOn.length ? ' · WC: ' + wcOn.map((c) => c.label + (c.slots ? ` (${c.slots})` : '')).join(', ') : '') +
    (preTourn ? " · Tournament hasn't started" : '');

  const valStr = ({ name, val, hasPicks }: RankedTeam) => {
    if (!hasPicks) return '—';
    const strokesView = strokeMode && view === 'strokes' && started;
    const dv = strokesView ? pool.teamStrokes(name) : val;
    if (preTourn || dv === null) return '--';
    return strokesView ? String(dv) : pool.fmtValue(dv);
  };
  const scoreColor = (r: RankedTeam) =>
    !r.hasPicks || r.val === null || preTourn || pool.higherIsBetter() ? 'var(--cream)' : r.val < 0 ? 'var(--score-up)' : r.val > 0 ? 'var(--score-dn)' : 'var(--cream)';

  const top3 = ranked.slice(0, 3);
  const podiumOrder = top3.length >= 3 ? [1, 0, 2] : top3.length === 2 ? [1, 0] : [0];

  return (
    <section>
      <PageHeader eyebrow={[ti.year, ti.tournament].filter(Boolean).join(' · ')} title={ti.pool || 'Pool Maxxing'} sub={rules} action={<ScoreRefresh />} />

      {preTourn && (
        <div className="card mb-4 flex items-center justify-center gap-2 border-gold-d p-4 text-center font-display tracking-wider text-gold"><ScheduleRounded fontSize="small" /> Tournament hasn't started</div>
      )}

      {top3.length > 0 && (
        <div
          className="mb-4 grid items-end gap-2.5"
          style={{ gridTemplateColumns: top3.length >= 3 ? '1fr 1.25fr 1fr' : top3.length === 2 ? '1fr 1.25fr' : '1fr' }}
        >
          {podiumOrder.map((i) => {
            const r = top3[i];
            const p = PODIUM[i];
            const bonus = showBonus && !preTourn ? fmtBonus(pool.bonusesFor(r.name)) : '';
            return (
              <button
                key={r.name}
                onClick={() => setDetail(r.name)}
                className="card relative cursor-pointer p-3 text-left transition-colors hover:bg-bg3 sm:p-4"
                style={{ borderColor: p.bd }}
              >
                <span className="pointer-events-none absolute -top-2 right-2 font-display text-[5rem] leading-none opacity-10" style={{ color: p.color }}>
                  {i + 1}
                </span>
                <div className="relative mb-2 flex items-center justify-between">
                  <span className="rounded px-2 py-0.5 text-xs font-medium" style={{ color: p.color, background: p.bg, border: `1px solid ${p.bd}` }}>
                    {i === 0 && <StarRounded sx={{ fontSize: 12, verticalAlign: '-1px', mr: 0.25 }} />}
                    {p.label}
                  </span>
                  {showPay && r.hasPicks && !preTourn && placings[i]?.payout ? <span className="font-mono text-xs text-green-l">{money(placings[i].payout)}</span> : null}
                </div>
                <div className="relative mb-2 flex justify-center">
                  <AvatarFor pool={pool} name={r.name} size={i === 0 ? 96 : 72} border={p.color} />
                </div>
                <div className="relative truncate text-center font-semibold" style={{ fontSize: i === 0 ? '1.3rem' : '1.1rem' }}>{r.name}</div>
                <div className="relative mt-1 text-center font-display leading-none tracking-wide" style={{ fontSize: i === 0 ? '3rem' : '2.3rem', color: scoreColor(r) }}>
                  {valStr(r)}
                </div>
                {bonus && bonus !== '—' && <div className="relative mt-1 text-center text-xs text-green-l">{bonus}</div>}
                <div className="relative mt-3 hidden grid-cols-3 gap-1 sm:grid">{chipsFor(r.name, r.hasPicks)}</div>
              </button>
            );
          })}
        </div>
      )}

      <div className="card">
        <div className="card-hd">
          <h2>{`${ti.year || ''} ${ti.tournament || ''} Pool`.trim()}</h2>
          {strokeMode && started && (
            <button className="btn-ghost" onClick={() => setView((v) => (v === 'score' ? 'strokes' : 'score'))}>
              View: {view === 'strokes' ? 'To Par' : 'Strokes'}
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Team</th>
                <th>{!strokeMode ? pool.modeLabel() : view === 'strokes' && started ? 'Strokes' : showBonus ? 'Score' : 'To Par'}</th>
                {showBonus && <th>Bonus</th>}
                {showPay && <th>Payout</th>}
                <th>Golfers</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((r, i) => (
                <tr key={r.name} className={'cursor-pointer ' + (i < 3 ? 'sm:hidden' : '')} style={{ opacity: r.hasPicks ? 1 : 0.6 }} onClick={() => setDetail(r.name)}>
                  <td>
                    <span className="badge bg-tint text-gray-l">{r.hasPicks && !preTourn && r.val !== null ? placings[i].label : '—'}</span>
                  </td>
                  <td className="whitespace-nowrap font-display text-base tracking-wider">{r.name} <OpenInNewRounded sx={{ fontSize: 12, color: 'var(--gray-l)', verticalAlign: '0' }} /></td>
                  <td className="font-mono font-medium whitespace-nowrap text-gold">{valStr(r)}</td>
                  {showBonus && <td className="font-mono text-xs text-green-l">{preTourn ? '—' : fmtBonus(pool.bonusesFor(r.name))}</td>}
                  {showPay && <td className="font-mono text-green-l">{r.hasPicks && !preTourn && placings[i].payout ? money(placings[i].payout) : '—'}</td>}
                  <td className="min-w-[280px]">
                    <div className="grid grid-cols-3 gap-1 lg:grid-cols-6">{chipsFor(r.name, r.hasPicks)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {wcOn.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-t border-line px-4 py-2.5">
            {(S.wcCategories || []).map((cat, i) => {
              if (cat.enabled === false) return null;
              const c = wcColor(S.wcCategories, i);
              return (
                <span key={i} className="rounded border px-2 py-0.5 text-[0.71rem]" style={{ background: c.bg, borderColor: c.border }}>
                  ● {cat.label} {cat.slots ? `(${cat.slots} req.)` : '(opt.)'}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {detail && <TeamDetailModal team={detail} onClose={() => setDetail(null)} />}
    </section>
  );
}

function AvatarFor({ pool, name, size, border }: { pool: Pool; name: string; size: number; border: string }) {
  const { profileForTeam } = usePool();
  return <Avatar name={name} photo={profileForTeam(name)?.photoUrl || pool.S.userPhotos?.[name]} size={size} border={border} />;
}
