import { Link, useParams } from 'react-router';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded';
import MilitaryTechRounded from '@mui/icons-material/MilitaryTechRounded';
import { PageHeader } from '../components/AppShell';
import { usePool } from '../hooks/usePool';
import { wcColor } from '../domain/colors';
import type { HistoryEntry } from '../domain/types';
import { PoolHistoryDashboard } from './PoolHistoryPage';

const title = (h: HistoryEntry) => (h.tournInfo?.year ? h.tournInfo.year + ' ' : '') + (h.tournInfo?.tournament || h.name || 'Tournament');
const valStr = (v: unknown) => (typeof v === 'number' ? (v > 1000 ? '$' + v.toLocaleString() : String(v)) : String(v ?? '—'));
const MEDAL = ['#e8c96a', '#c0c0c0', '#cd7f32'];

export default function HistoryPage() {
  const { id } = useParams();
  const { pool } = usePool();
  const hist = pool.S.history || [];

  if (id !== undefined) {
    const h = hist[Number(id)];
    if (!h) return <p className="text-gray-l">That tournament isn't in the history. <Link to="/history" className="text-gold underline">Back</Link></p>;
    return <HistoryDetail h={h} />;
  }

  return (
    <section>
      <PageHeader title="History" sub="Your results across finished pools" />
      <PoolHistoryDashboard />
      {!!hist.length && <h2 className="mt-8 mb-3 font-display text-2xl tracking-wide text-gold">Classic pool archive</h2>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {hist.map((h, i) => (
          <Link key={i} to={`/history/${i}`} className="card block p-4 transition-colors hover:border-gold-d hover:bg-bg3">
            <div className="flex items-center gap-1.5 font-display text-lg text-gold"><EmojiEventsRounded fontSize="small" /> {title(h)}</div>
            {h.tournInfo?.course && <div className="text-xs text-gray-l">{h.tournInfo.course}</div>}
            <div className="mt-1 text-xs text-gray-l">
              Saved {new Date(h.date).toLocaleDateString()} · {h.standings?.length || 0} teams
            </div>
            {!!h.standings?.length && (
              <div className="mt-2 border-t border-line pt-2">
                {h.standings.slice(0, 3).map((s, j) => (
                  <div key={j} className="flex justify-between gap-2 py-0.5 text-sm">
                    <span className="flex items-center gap-1.5"><MilitaryTechRounded fontSize="small" sx={{ color: MEDAL[j] }} /> {s.name}</span>
                    <span className="font-mono text-gold">{valStr(s.val)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-1.5 flex items-center justify-end gap-1 text-xs text-gold-l">View full standings <ChevronRightRounded fontSize="small" /></div>
          </Link>
        ))}
      </div>
    </section>
  );
}

function HistoryDetail({ h }: { h: HistoryEntry }) {
  const { pool } = usePool();
  const cats = pool.S.wcCategories || [];
  const picksOf = (t?: { picks?: string[]; wc?: any }) => (t ? [...(t.picks || []), ...(Array.isArray(t.wc) ? t.wc.flat() : Object.values(t.wc || {}).flat())] : []) as string[];
  return (
    <section>
      <Link to="/history" className="btn-ghost mb-3"><ArrowBackRounded fontSize="small" /> All tournaments</Link>
      <PageHeader title={title(h)} sub={`${h.tournInfo?.course ? h.tournInfo.course + ' · ' : ''}Archived ${new Date(h.date).toLocaleString()}`} />
      <div className="card">
        <div className="card-hd">
          <h2>Final Standings</h2>
          <span className="text-xs text-gray-l">{h.standings?.length || 0} teams</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr><th>Rank</th><th>Team</th><th>Score</th><th>Roster</th></tr>
            </thead>
            <tbody>
              {(h.standings || []).map((s, j) => (
                <tr key={j}>
                  <td><span className="badge gap-1 bg-tint whitespace-nowrap">{j < 3 ? <><MilitaryTechRounded sx={{ fontSize: 16, color: MEDAL[j] }} />{['1st', '2nd', '3rd'][j]}</> : j + 1}</span></td>
                  <td className="font-display text-base tracking-wider whitespace-nowrap">{s.name}</td>
                  <td className="font-mono font-medium text-gold">{valStr(s.val)}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {picksOf(h.teams?.[s.name]).map((p) => {
                        const ci = cats.findIndex((c) => c?.players?.includes(p));
                        const c = ci >= 0 ? wcColor(cats, ci) : null;
                        return <span key={p} className="chip" style={c ? { background: c.bg, borderColor: c.border } : undefined}>{p}</span>;
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
