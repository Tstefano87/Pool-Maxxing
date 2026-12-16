import { Modal } from './Modal';
import TrackChangesRounded from '@mui/icons-material/TrackChangesRounded';
import { Avatar } from './Avatar';
import { GolferRow, NotCountingDivider, teamCards } from './GolferRow';
import { usePool } from '../hooks/usePool';
import { fmtScore } from '../domain/format';

export function TeamDetailModal({ team, onClose }: { team: string; onClose: () => void }) {
  const { pool, profileForTeam } = usePool();
  const ranked = pool.rankedTeams();
  const rank = ranked.findIndex((r) => r.name === team) + 1;
  const total = pool.teamToPar(team);
  const { counted, dropped } = teamCards(pool, team);
  const border = rank === 1 ? 'var(--gold)' : rank === 2 ? '#c4c4c4' : rank === 3 ? '#d48d52' : 'var(--green-l)';
  const score = pool.S.scoring.mode !== 'stroke' ? pool.fmtValue(pool.teamValue(team)) : total !== null ? fmtScore(total) : '-';

  return (
    <Modal onClose={onClose}>
      <div className="mb-3.5 flex items-center gap-2.5">
        <Avatar name={team} photo={profileForTeam(team)?.photoUrl || pool.S.userPhotos?.[team]} size={44} border={border} />
        <div>
          <h2 className="font-display text-2xl leading-tight tracking-wide text-gold">{team}'s Team</h2>
          <div className="font-display text-sm tracking-wide">
            <span className="text-green-l">#{rank}</span>
            <span className="mx-1 opacity-40">·</span>
            <span className="text-gold">{score}</span>
          </div>
        </div>
      </div>
      {pool.bonusesFor(team).map((b, i) => (
        <div key={i} className="mb-1 text-sm text-green-l">
          <span className="inline-flex items-center gap-1"><TrackChangesRounded fontSize="small" /> Bonus: {b.reason}</span> ({b.type === 'strokes' ? `-${b.val} strokes` : `-${b.val}%`})
        </div>
      ))}
      {counted.length + dropped.length === 0 && <p className="text-sm text-gray-l">No picks yet.</p>}
      {counted.map((c) => <GolferRow key={c.n} pool={pool} name={c.n} catIdx={c.catIdx} counted />)}
      {dropped.length > 0 && <NotCountingDivider />}
      {dropped.map((c) => <GolferRow key={c.n} pool={pool} name={c.n} catIdx={c.catIdx} counted={false} />)}
    </Modal>
  );
}
