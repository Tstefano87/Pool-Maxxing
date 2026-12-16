import { chipAbbr, fmtScore, fmtThru, isPlayerWD, SORT_LAST } from '../domain/format';
import type { Pool } from '../domain/pool';
import { wcColor } from '../domain/colors';

const medal = (pos?: string) =>
  pos === '1' || pos === 'T1' ? '#e8c96a' : pos === '2' || pos === 'T2' ? '#b0bec5' : pos === '3' || pos === 'T3' ? '#cd7f32' : undefined;

/** One golfer on a standings row (ported from legacy _buildChip). */
export function GolferChip({
  pool,
  name,
  counted,
  wcIdx,
  highlight,
}: {
  pool: Pool;
  name: string;
  counted: boolean;
  wcIdx: number;
  highlight?: string;
}) {
  const started = pool.tournamentStarted();
  const ps = pool.playerScore(name);
  const gd = pool.gpd(name);
  const score = ps.total != null && ps.total < SORT_LAST ? fmtScore(ps.total) : '--';
  const wd = started && isPlayerWD(gd);
  const cut = (ps.cut || gd.thru === 'CUT') && !wd;
  const tt = !wd && !cut ? pool.teeTime(name) : null;
  const mc = medal(gd.pos);
  const thruDisp = gd.cut ? 'CUT' : gd.wd ? 'WD' : gd.betweenRounds && tt ? fmtThru(tt) : fmtThru(gd.thru);

  let sub: React.ReactNode = null;
  if (started) {
    sub = wd ? (
      <>WD · <span className="text-dn">{score}</span></>
    ) : cut ? (
      <>CUT · <span className="text-dn">{score}</span></>
    ) : ps.notStarted && tt ? (
      fmtThru(tt)
    ) : gd.betweenRounds && tt ? (
      <><span style={{ color: mc }}>{gd.pos || '-'}</span> · {fmtThru(tt)}</>
    ) : (
      <span style={{ color: mc, fontWeight: mc ? 700 : undefined }}>
        {gd.pos || '-'} · {score} · {thruDisp}
      </span>
    );
  }

  const c = wcIdx >= 0 ? wcColor(pool.S.wcCategories, wcIdx) : null;
  const style: React.CSSProperties = {
    ...(c ? { background: c.bg, borderColor: c.border } : {}),
    ...(cut ? { borderLeft: '2px solid var(--cut-color)' } : {}),
    ...(wd ? { borderLeft: '2px solid var(--orange)' } : {}),
    ...(!counted && started ? { opacity: 0.35 } : {}),
    ...(highlight && !cut && !wd ? { borderColor: highlight, borderWidth: 2, boxShadow: `0 0 6px ${highlight}66` } : {}),
  };
  return (
    <span className="chip" style={style} title={name}>
      <span className="hidden sm:inline">{name}</span>
      <span className="sm:hidden">{chipAbbr(name)}</span>
      {wd && <span className="ml-1 rounded bg-orange/20 px-1 text-[0.55rem] text-orange">WD</span>}
      {sub && <span className="mt-px block truncate font-mono text-[0.58rem] leading-tight text-gray-l">{sub}</span>}
    </span>
  );
}

export function EmptySlot({ n }: { n: number }) {
  return <span className="chip font-mono text-gray-l opacity-50">{n}</span>;
}
