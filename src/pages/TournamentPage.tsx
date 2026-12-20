import { useMemo, useState } from 'react';
import PersonRounded from '@mui/icons-material/PersonRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import { PageHeader } from '../components/AppShell';
import { ScoreRefresh } from '../components/ScoreRefresh';
import { Headshot } from '../components/Headshot';
import { useAuth } from '../hooks/useAuth';
import { usePool } from '../hooks/usePool';
import { espnNum, fmtScore, fmtThru, isPlayerWD, normName, posRank, sStr, SORT_LAST } from '../domain/format';
import { wcColor } from '../domain/colors';
import type { Pool } from '../domain/pool';
import type { Live } from '../domain/types';

type SortCol = 'pos' | 'player' | 'score' | 'today' | 'thru' | 'r1' | 'r2' | 'r3' | 'r4' | 'total' | 'pickedBy';
const strokeSum = (p: Live) => [p.r1, p.r2, p.r3, p.r4].filter((r): r is number => r != null && r >= 60).reduce((s, r) => s + r, 0);
const thruRank = (t: unknown) => (!t || t === '--' ? 0 : t === 'F' ? 19 : t === 'CUT' ? 20 : parseInt(String(t)) || 0);

function pickersOf(pool: Pool) {
  const pb = pool.pickerMap();
  const norm: Record<string, string[]> = {};
  for (const k of Object.keys(pb)) norm[normName(k)] = pb[k];
  return (n: string) => {
    const a = pool.resolveAlias(n);
    return pb[n] || pb[a] || norm[normName(n)] || norm[normName(a)] || [];
  };
}

export default function TournamentPage() {
  const { pool, scores } = usePool();
  const face = (n: string) => <Headshot info={scores.players[n] ?? scores.players[pool.resolveAlias(n)]} />;
  const { session } = useAuth();
  const me = session!.user ?? '';
  const S = pool.S;
  const [sort, setSort] = useState<{ col: SortCol; dir: number }>({ col: 'pos', dir: 1 });
  const [pickedOnly, setPickedOnly] = useState(false);
  const pickers = useMemo(() => pickersOf(pool), [pool]);

  const ti = S.tournInfo;
  const started = pool.tournamentStarted();
  const teeTimes = S.teeTimes || {};
  const hasTee = Object.keys(teeTimes).length > 0;
  const lastSync = S.lastScoreSync ? new Date(S.lastScoreSync as any) : null;

  const rows = useMemo(() => {
    if (started) {
      const seen: Record<string, boolean> = {};
      const names = [...(S.draftablePlayers || []), ...Object.keys(S.liveScores || {})].filter((n) => {
        const nn = normName(n), na = normName(pool.resolveAlias(n));
        if (seen[nn] || (na !== nn && seen[na])) return false;
        seen[nn] = true;
        if (na !== nn) seen[na] = true;
        return true;
      });
      const base = names.map((n) => ({ name: n, ...pool.gpd(n) })).filter((p) => p.pos !== undefined && p.pos !== '?');
      const tier = (p: Live) => (isPlayerWD(p) ? 2 : p.cut ? 1 : 0);
      const score = (n: string) => pool.playerScore(n).total ?? SORT_LAST;
      const { col, dir } = sort;
      return base.sort((a, b) => {
        const at = tier(a), bt = tier(b);
        if (at !== bt) return at - bt;
        if (at > 0) return score(a.name) - score(b.name);
        switch (col) {
          case 'player': return a.name.localeCompare(b.name) * dir;
          case 'score': return (score(a.name) - score(b.name)) * dir;
          case 'today': return ((espnNum(a.today) ?? SORT_LAST) - (espnNum(b.today) ?? SORT_LAST)) * dir;
          case 'thru': return (thruRank(a.thru) - thruRank(b.thru)) * dir;
          case 'r1': case 'r2': case 'r3': case 'r4': return (((a[col] as number) || 0) - ((b[col] as number) || 0)) * dir;
          case 'total': return (strokeSum(a) - strokeSum(b)) * dir;
          case 'pickedBy': return pickers(a.name).join(',').localeCompare(pickers(b.name).join(',')) * dir;
          default: return (posRank(a.pos) - posRank(b.pos)) * dir;
        }
      });
    }
    if (hasTee) {
      const exact: Record<string, string> = {};
      (S.draftablePlayers || []).forEach((n) => (exact[normName(n)] = n));
      return Object.entries(teeTimes)
        .map(([n, tt]) => ({ name: exact[normName(n)] || exact[normName(pool.resolveAlias(n))] || n, tt, ts: new Date(tt).getTime() }))
        .sort((a, b) => a.ts - b.ts);
    }
    return [...new Set(S.draftablePlayers || [])]
      .map((name) => ({ name, rank: S.playerOdds?.[name]?.rank || SORT_LAST }))
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  }, [pool, sort, started, hasTee, pickers, S, teeTimes]);

  const visible = pickedOnly ? rows.filter((r) => pickers(r.name).length > 0) : rows;
  const et = pool.exactaTrifecta();
  const etPlayers = et.trifectaPlayers.length ? et.trifectaPlayers : et.exactaPlayers;
  const etColor = et.trifectaPlayers.length ? '#e22e85' : '#b0bec5';
  const earn = pool.isEarnings() || pool.S.scoring.mode === 'projected';

  const Th = ({ col, children, className = '' }: { col: SortCol; children: React.ReactNode; className?: string }) => (
    <th
      className={'cursor-pointer select-none hover:text-cream ' + className}
      onClick={() => setSort((s) => ({ col, dir: s.col === col ? -s.dir : 1 }))}
    >
      {children}
      {started && sort.col === col ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </th>
  );

  const wcBadges = (name: string) =>
    pool.playerWcCats(name).map((ci) => {
      const c = wcColor(S.wcCategories, ci);
      return (
        <span key={ci} className="ml-1 rounded border px-1 text-[11px]" style={{ background: c.bg, borderColor: c.border }}>
          {S.wcCategories[ci]?.label || 'WC'}
        </span>
      );
    });
  const teamPills = (name: string) =>
    pickers(name).map((t) => (
      <span
        key={t}
        className={'mr-1 inline-block rounded-full border px-2 py-px text-xs whitespace-nowrap ' + (t === me ? 'border-green-l bg-green-l/20 font-medium text-green-l' : 'border-line bg-tint text-gray-l')}
      >
        {t}
      </span>
    ));
  const odds = (name: string) => {
    const o = pool.oddsFor(name);
    return o ? <span className="ml-1 rounded bg-gold/10 px-1 font-mono text-[11px] text-gold-l">{o}</span> : null;
  };

  let cutShown = false, wdShown = false;

  return (
    <section>
      <PageHeader
        eyebrow={[ti.year, ti.tournament].filter(Boolean).join(' · ')}
        title={`${ti.tournament || 'Tournament'} Leaderboard`}
        sub={`Par ${ti.par || '72'}${ti.course ? ' · ' + ti.course : ''}${!started && hasTee ? ' · Tee times posted' : ''}`}
        action={<ScoreRefresh />}
      />
      {!started && !hasTee && (
        <div className="card mb-4 flex items-center justify-center gap-2 p-4 text-center font-display text-gold"><ScheduleRounded fontSize="small" /> Tournament hasn't started. Showing the field by world ranking.</div>
      )}
      <div className="card">
        <div className="card-hd">
          <h2>{started ? 'Live Leaderboard' : hasTee ? 'Tee Times' : 'Field'}</h2>
          <div className="flex items-center gap-2">
            {lastSync && <span className="font-mono text-xs text-gray-l">Synced {lastSync.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>}
            <button className="btn-ghost" onClick={() => setPickedOnly((v) => !v)} style={pickedOnly ? { outline: '1px solid var(--green-l)' } : undefined}>
              <PersonRounded fontSize="small" /> {pickedOnly ? 'Picked only' : 'All players'}
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <Th col="pos">{started ? 'Pos' : hasTee ? 'Tee' : 'Rank'}</Th>
                <Th col="player">Player</Th>
                <Th col="score">Score</Th>
                <Th col="today">Today</Th>
                <Th col="thru">Thru</Th>
                <Th col="r1" className="hidden md:table-cell">R1</Th>
                <Th col="r2" className="hidden md:table-cell">R2</Th>
                <Th col="r3" className="hidden md:table-cell">R3</Th>
                <Th col="r4" className="hidden md:table-cell">R4</Th>
                <Th col="total" className="hidden md:table-cell">Total</Th>
                {earn && <th>Earn</th>}
                <Th col="pickedBy">Picked by</Th>
              </tr>
            </thead>
            <tbody>
              {!visible.length && (
                <tr>
                  <td colSpan={12} className="py-7 text-center text-gray-l">{pickedOnly ? 'No picked players yet' : 'Waiting for scores…'}</td>
                </tr>
              )}
              {visible.map((r: any) => {
                const mine = pickers(r.name).includes(me);
                const drafted = pickers(r.name).length > 0;
                if (!started) {
                  const d = r.tt ? new Date(r.tt) : null;
                  const lead = d ? (isNaN(d.getTime()) ? r.tt : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) : r.rank < SORT_LAST ? '#' + r.rank : '—';
                  return (
                    <tr key={r.name} style={{ borderLeft: mine ? '3px solid var(--green-l)' : drafted ? '3px solid var(--gold-d)' : undefined, opacity: drafted ? 1 : 0.65 }}>
                      <td><span className="badge bg-tint whitespace-nowrap text-gray-l">{lead}</span></td>
                      <td className={'whitespace-nowrap ' + (mine ? 'text-green-l' : '')}>{face(r.name)}{r.name}{odds(r.name)}{wcBadges(r.name)}</td>
                      <td className="font-mono text-gray-l">--</td><td className="font-mono text-gray-l">--</td><td className="font-mono text-gray-l">--</td>
                      <td className="hidden md:table-cell">—</td><td className="hidden md:table-cell">—</td><td className="hidden md:table-cell">—</td><td className="hidden md:table-cell">—</td><td className="hidden md:table-cell">—</td>
                      {earn && <td>—</td>}
                      <td>{teamPills(r.name)}</td>
                    </tr>
                  );
                }
                const p = r as Live & { name: string; live?: boolean };
                const ps = pool.playerScore(p.name);
                const sc = ps.total != null && ps.total < SORT_LAST ? fmtScore(ps.total) : '--';
                const today = ps.notStarted ? '--' : fmtScore(p.today) || sStr(p.today) || '--';
                const wd = isPlayerWD(p);
                const posCls =
                  p.pos === '1' || p.pos === 'T1' ? 'bg-[#e8c96a] text-black' : p.pos === '2' || p.pos === 'T2' ? 'bg-[#c0c0c0] text-black' : p.pos === '3' || p.pos === 'T3' ? 'bg-[#cd7f32] text-black' : wd ? 'bg-orange/25 text-orange' : p.cut ? 'bg-red/25 text-red-l' : 'bg-tint text-gray-l';
                const tt = p.betweenRounds ? pool.teeTime(p.name) : null;
                const thru = p.cut ? 'CUT' : p.wd ? 'WD' : tt ? fmtThru(tt) : fmtThru(p.thru);
                const etIdx = etPlayers.indexOf(p.name);
                const divider = !cutShown && p.cut && !wd ? ((cutShown = true), 'CUT LINE') : !wdShown && wd ? ((wdShown = true), 'WITHDRAWN') : null;
                return [
                  divider && (
                    <tr key={p.name + '-div'}>
                      <td colSpan={12} className="bg-red/10 py-1 text-center text-xs text-red-l">{divider}</td>
                    </tr>
                  ),
                  <tr
                    key={p.name}
                    style={{
                      ...(mine ? { borderLeft: '3px solid var(--green)', background: 'rgba(0,103,71,.1)' } : {}),
                      ...(etIdx >= 0 ? { boxShadow: `inset 0 0 0 1px ${etColor}` } : {}),
                    }}
                  >
                    <td><span className={'badge ' + posCls}>{sStr(p.pos)}</span></td>
                    <td className="whitespace-nowrap">
                      {face(p.name)}
                      {parseInt(String(p.thru)) > 0 && parseInt(String(p.thru)) < 18 && <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-up align-middle" />}
                      {p.name}{odds(p.name)}{wcBadges(p.name)}
                    </td>
                    <td className={'font-mono ' + (sc.startsWith('-') ? 'text-up' : sc.startsWith('+') ? 'text-dn' : '')}>{sc}</td>
                    <td className={'font-mono ' + (today.startsWith('-') ? 'text-up' : today.startsWith('+') ? 'text-dn' : 'text-gray-l')}>{today}</td>
                    <td className="font-mono text-xs whitespace-nowrap text-gray-l">{thru}</td>
                    <td className="hidden font-mono md:table-cell">{p.r1 || '—'}</td>
                    <td className="hidden font-mono md:table-cell">{p.r2 || '—'}</td>
                    <td className="hidden font-mono md:table-cell">{p.r3 || '—'}</td>
                    <td className="hidden font-mono md:table-cell">{p.r4 || '—'}</td>
                    <td className="hidden font-mono font-medium text-gold md:table-cell">{strokeSum(p) || '—'}</td>
                    {earn && (() => { const e = pool.playerProjectedEarn(p.name); return <td className="font-mono text-green-l">{e ? '$' + (e / 1000).toFixed(0) + 'K' : '—'}</td>; })()}
                    <td>{teamPills(p.name)}</td>
                  </tr>,
                ];
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
