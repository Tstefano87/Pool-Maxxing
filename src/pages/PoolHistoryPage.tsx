import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useTheme } from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import { LineChart } from '@mui/x-charts/LineChart';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import MilitaryTechRounded from '@mui/icons-material/MilitaryTechRounded';
import { PageHeader } from '../components/AppShell';
import { EventLogo } from '../components/EventLogo';
import { Loading } from '../components/guards';
import { useAuth } from '../hooks/useAuth';
import { historyStats, type PoolRecord } from '../domain/history';
import { myHistory } from '../lib/history';

const MEDAL = ['#e8c96a', '#c0c0c0', '#cd7f32'];
const GOLD = '#e8c96a';
export const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const year = (r: { eventStart: string }) => r.eventStart.slice(0, 4);

/** Finished pools you played in, read once per visit to the page. */
function useMyHistory() {
  const { fbUser } = useAuth();
  const uid = fbUser?.uid ?? '';
  const [records, setRecords] = useState<PoolRecord[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!uid || import.meta.env.VITE_MOCK_URL) return setRecords([]);
    myHistory(uid).then(setRecords, (e) => {
      console.error('[history]', e);
      setError('Couldn’t load your history. Refresh the page to try again.');
      setRecords([]);
    });
  }, [uid]);
  return { uid, records, error };
}

function Panel({ title, sub, children, className = '' }: { title: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section className={'card ' + className}>
      <div className="card-hd"><h2>{title}</h2>{sub && <span className="text-xs text-gray-l">{sub}</span>}</div>
      <div className="p-3">{children}</div>
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="card p-4">
      <div className="text-sm text-gray-l">{label}</div>
      <div className="mt-1 font-display text-4xl leading-none tracking-wider text-cream tabular-nums">{value}</div>
      {note && <div className="mt-1 text-xs text-gray-l">{note}</div>}
    </div>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="py-8 text-center text-sm text-gray-l">{children}</p>;

/** Your record across finished pools: finishes over time, golfers, rivals and champions. */
export function PoolHistoryDashboard() {
  const { uid, records, error } = useMyHistory();
  if (records === null) return <Loading label="Loading history…" />;
  return <HistoryCharts uid={uid} records={records} error={error} />;
}

export function HistoryCharts({ uid, records, error = '' }: { uid: string; records: PoolRecord[]; error?: string }) {
  const green = useTheme().palette.secondary.main;
  const s = useMemo(() => historyStats(records, uid), [records, uid]);

  const pools = [...records].sort((a, b) => b.eventStart.localeCompare(a.eventStart));
  const chartH = 260;
  const barH = (n: number) => Math.max(160, n * 32 + 40);
  const finishLabel = (i: number) => (s.finishes[i] ? s.finishes[i].label + ' ' + year(s.finishes[i]) : '');

  return (
    <div className="flex flex-col gap-4">
      {error && <div className="card border-red/40 p-4 text-sm text-red-l">{error}</div>}
      {!records.length && !error && (
        <div className="card p-4 text-sm text-gray-l">
          Nothing here yet. When a host closes a finished pool you played in, its final standings are saved here and these charts fill in.
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pools played" value={String(s.played)} />
        <Stat label="Wins" value={String(s.wins)} note={s.played ? Math.round((s.wins / s.played) * 100) + '% of pools' : undefined} />
        <Stat label="Top-3 finishes" value={String(s.podiums)} />
        <Stat label="Field beaten" value={s.avgBeat === null ? '—' : s.avgBeat + '%'} note="Average share of teams you finished ahead of" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Finish by tournament" sub="Share of the field you beat" className="lg:col-span-2">
          <LineChart
            height={chartH}
            xAxis={[{ scaleType: 'point', data: s.finishes.map((_, i) => i), valueFormatter: finishLabel }]}
            yAxis={[{ min: 0, max: 100, valueFormatter: (v: number) => v + '%' }]}
            series={[
              {
                data: s.finishes.map((f) => f.beat),
                label: 'Field beaten',
                color: GOLD,
                curve: 'linear',
                valueFormatter: (v, { dataIndex }) => {
                  const f = s.finishes[dataIndex];
                  return v == null || !f ? '' : v + '% · ' + ordinal(f.place) + ' of ' + f.teams;
                },
              },
            ]}
            grid={{ horizontal: true }}
            hideLegend
          />
        </Panel>
        <Panel title="Where you finish" sub="Pools by final place">
          <BarChart
            height={chartH}
            xAxis={[{ scaleType: 'band', data: s.placeCounts.map((p) => ordinal(p.place)) }]}
            yAxis={[{ tickMinStep: 1 }]}
            series={[{ data: s.placeCounts.map((p) => p.count), label: 'Pools', color: green }]}
            grid={{ horizontal: true }}
            hideLegend
          />
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Top performers" sub="Your golfers with the best average finish">
          {s.topPerformers.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr><th>Golfer</th><th className="text-right">Picked</th><th className="text-right">Avg finish</th><th className="text-right">Best</th></tr></thead>
                <tbody>
                  {s.topPerformers.map((g) => (
                    <tr key={g.golfer}>
                      <td className="whitespace-nowrap">{g.golfer}</td>
                      <td className="text-right font-mono tabular-nums">{g.picks}</td>
                      <td className="text-right font-mono tabular-nums text-gold">{g.avgFinish}</td>
                      <td className="text-right font-mono">{g.best}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Golfers you draft show up here once a pool finishes.</Empty>
          )}
        </Panel>
        <Panel title="Most drafted" sub="Golfers you pick most">
          <BarChart
            height={barH(s.mostDrafted.length)}
            layout="horizontal"
            yAxis={[{ scaleType: 'band', data: s.mostDrafted.map((g) => g.golfer), width: 130 }]}
            xAxis={[{ tickMinStep: 1 }]}
            series={[{ data: s.mostDrafted.map((g) => g.picks), label: 'Times picked', color: green }]}
            grid={{ vertical: true }}
            hideLegend
          />
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Head to head" sub="Against people you've shared pools with">
          {s.rivals.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr><th>Player</th><th className="text-right">Pools</th><th className="text-right">Ahead</th><th className="text-right">Behind</th></tr></thead>
                <tbody>
                  {s.rivals.map((r) => (
                    <tr key={r.uid}>
                      <td className="whitespace-nowrap">{r.name}</td>
                      <td className="text-right font-mono tabular-nums">{r.meetings}</td>
                      <td className="text-right font-mono tabular-nums text-green-l">{r.ahead}</td>
                      <td className="text-right font-mono tabular-nums text-red-l">{r.behind}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>Your record against each player appears after your first finished pool.</Empty>
          )}
        </Panel>
        <Panel title="Pool champions" sub="Wins in pools you played">
          <BarChart
            height={barH(s.champions.length)}
            layout="horizontal"
            yAxis={[{ scaleType: 'band', data: s.champions.map((c) => c.name), width: 130 }]}
            xAxis={[{ tickMinStep: 1 }]}
            series={[{ data: s.champions.map((c) => c.wins), label: 'Wins', color: GOLD }]}
            grid={{ vertical: true }}
            hideLegend
          />
        </Panel>
      </div>

      <Panel title="Finished pools" sub={pools.length ? pools.length + ' total' : undefined}>
        {pools.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pools.map((r) => {
              const me = r.teams.find((t) => t.uid === uid);
              const winners = r.teams.filter((t) => t.place === 1).map((t) => t.name).join(' and ');
              return (
                <Link key={r.poolId} to={'/history/pool/' + r.poolId} className="flex items-center gap-3 rounded-lg border border-line p-3 transition-colors hover:bg-bg3">
                  <EventLogo eventId={r.eventId} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{r.name}</div>
                    <div className="truncate text-sm text-gray-l">{r.eventName} {year(r)}</div>
                    <div className="text-xs text-gray-l">
                      Won by {winners || '—'}
                      {me && ' · You: ' + ordinal(me.place) + ' of ' + r.teams.length}
                    </div>
                  </div>
                  <ChevronRightRounded fontSize="small" className="text-gray-l" />
                </Link>
              );
            })}
          </div>
        ) : (
          <Empty>No finished pools yet.</Empty>
        )}
      </Panel>
    </div>
  );
}

/** One finished pool's final standings. */
export default function PoolRecordPage() {
  const { poolId } = useParams();
  const { uid, records } = useMyHistory();
  if (records === null) return <Loading label="Loading history…" />;
  const r = records.find((x) => x.poolId === poolId);
  if (!r) return <p className="text-gray-l">That pool isn't in your history. <Link to="/history" className="text-gold underline">Back</Link></p>;
  return (
    <section>
      <Link to="/history" className="btn-ghost mb-3"><ArrowBackRounded fontSize="small" /> History</Link>
      <PageHeader eyebrow={r.eventName + ' ' + year(r)} title={r.name} sub={r.teams.length + ' teams' + (r.buyIn ? ' · $' + r.buyIn + ' buy-in' : '')} />
      <div className="card">
        <div className="card-hd"><h2>Final standings</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th>Place</th><th>Team</th><th>Total</th><th>Golfers</th></tr></thead>
            <tbody>
              {r.teams.map((t) => (
                <tr key={t.uid || t.name} style={t.uid === uid ? { borderLeft: '3px solid var(--green-l)' } : undefined}>
                  <td>
                    <span className="badge gap-1 bg-tint whitespace-nowrap">
                      {t.place <= 3 && <MilitaryTechRounded sx={{ fontSize: 16, color: MEDAL[t.place - 1] }} />}
                      {ordinal(t.place)}
                    </span>
                  </td>
                  <td className="font-display text-base tracking-wider whitespace-nowrap">{t.name}</td>
                  <td className="font-mono font-medium text-gold">{t.valText}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {t.picks.map((p) => (
                        <span key={p.golfer} className="chip">{p.golfer}{p.pos && <span className="ml-1 font-mono text-gray-l">{p.pos}</span>}</span>
                      ))}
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
