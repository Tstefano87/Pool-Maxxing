import { Link } from 'react-router';
import { PageHeader } from '../components/AppShell';
import { ScoreRefresh } from '../components/ScoreRefresh';
import { GolferRow, NotCountingDivider, teamCards } from '../components/GolferRow';
import { useAuth } from '../hooks/useAuth';
import { usePool } from '../hooks/usePool';
import { fmtScore } from '../domain/format';

export default function MyTeamPage() {
  const { pool } = usePool();
  const { session } = useAuth();
  const me = session!.user!; // RequirePool guarantees a team

  const all = pool.teamAllPicks(me);
  if (!all.length)
    return (
      <section>
        <PageHeader title="My Team" sub="No picks yet." />
        <div className="card p-5 text-center text-sm text-gray-l">
          Your team will show here once you've drafted. <Link to="/draft" className="text-gold underline">Go to the draft</Link>
        </div>
      </section>
    );

  const rank = pool.rankedTeams().findIndex((r) => r.name === me) + 1;
  const total = pool.teamToPar(me);
  const { counted, dropped } = teamCards(pool, me);
  const ti = pool.S.tournInfo;

  return (
    <section>
      <PageHeader eyebrow={[ti.year, ti.tournament].filter(Boolean).join(' · ')} title={`${me}'s Team`} action={<ScoreRefresh />} />
      <div className="mb-4 flex gap-2.5">
        <Stat label="Rank" value={`#${rank}`} color="var(--green-l)" />
        {pool.S.scoring.mode !== 'stroke' ? (
          <Stat label={pool.modeLabel()} value={pool.fmtValue(pool.teamValue(me))} />
        ) : (
          <Stat label={pool.hasBonus() ? 'Score' : 'To Par'} value={total !== null ? fmtScore(total) : '-'} />
        )}
      </div>
      <div className="max-w-2xl">
        {counted.map((c) => <GolferRow key={c.n} pool={pool} name={c.n} catIdx={c.catIdx} counted />)}
        {dropped.length > 0 && <NotCountingDivider />}
        {dropped.map((c) => <GolferRow key={c.n} pool={pool} name={c.n} catIdx={c.catIdx} counted={false} />)}
      </div>
    </section>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="card min-w-28 px-4 py-2.5">
      <div className="text-xs text-gray-l">{label}</div>
      <div className="font-display text-3xl leading-none tracking-wide" style={{ color }}>{value}</div>
    </div>
  );
}
