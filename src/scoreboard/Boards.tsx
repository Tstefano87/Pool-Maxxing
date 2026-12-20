// Leaderboards for team formats, skins and the Ryder Cup (stroke play, Stableford and match play are in Leaderboard.tsx).
import { Fragment, useState } from 'react';
import type { EventDoc } from './events';
import { pts, ryderPoints, SESSION_KINDS, skins, teamBalls, teamBoard, teamCardId, teamMatches } from './formats';
import { emptyCard, HoleGrid, Player, type Names } from './Leaderboard';
import { cardLine, rank, toPar, type Card } from './scoring';

/** Ryder Cup team colors, readable with white text in both themes. */
export const TEAM_COLORS = ['#1f5fa8', '#c0283a'] as const;

const Empty = ({ children }: { children: string }) => <p className="card px-4 py-8 text-center text-gray-l">{children}</p>;

function MatchCard({ a, b, label, up, done, mine }: { a: React.ReactNode; b: React.ReactNode; label: string; up: number; done: boolean; mine?: boolean }) {
  return (
    <div className={'card grid grid-cols-[1fr_auto_1fr] items-center gap-3 p-4 ' + (mine ? 'border-gold-d' : '')}>
      <span className={'min-w-0 ' + (up > 0 ? 'font-semibold text-cream' : 'text-gray-l')}>{a}</span>
      <span className={'rounded-md px-3 py-1 text-center text-sm font-semibold tabular-nums ' + (done ? 'bg-green text-white' : 'bg-bg3')}>{label}</span>
      <span className={'min-w-0 text-right ' + (up < 0 ? 'font-semibold text-cream' : 'text-gray-l')}>{b}</span>
    </div>
  );
}

export function TeamBoard({ e, cards, names, me }: { e: EventDoc; cards: Record<string, Card>; names: Names; me: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const f = e.format as 'bestball' | 'scramble';
  const c = e.course;
  const rows = teamBoard(f, e.groups, cards, c, e.handicaps, e.opts.best);
  const ms = e.opts.h2h ? teamMatches(f, e.groups, cards, c, e.handicaps, e.opts.best) : [];
  if (!rows.length) return <Empty>Teams appear once the host puts golfers in groups. Each group is a team.</Empty>;
  const count = f === 'bestball' && e.opts.best === 2 ? 'The best 2 scores count on each hole.' : f === 'bestball' ? 'The best score counts on each hole.' : 'One score per team on each hole.';

  return (
    <div className="flex flex-col gap-4">
      {ms.length > 0 && (
        <div className="flex flex-col gap-3">
          {ms.map((m) => <MatchCard key={m.a.id} a={m.a.name} b={m.b.name} label={m.label} up={m.up} done={m.done} mine={[...m.a.uids, ...m.b.uids].includes(me)} />)}
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead className="bg-bg3 text-left text-gray-l">
            <tr>
              <th className="w-14 px-3 py-2 font-medium">Pos</th>
              <th className="px-3 py-2 font-medium">Team</th>
              <th className="px-3 py-2 text-right font-medium">{e.handicaps ? 'Net' : 'To par'}</th>
              <th className="px-3 py-2 text-right font-medium">Thru</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const g = e.groups.find((x) => x.id === r.id)!;
              const balls = teamBalls(f, g, cards, c, e.handicaps);
              return (
                <Fragment key={r.id}>
                  <tr onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id} className={'cursor-pointer transition-colors hover:bg-tint-hi ' + (r.uids.includes(me) ? 'bg-tint' : '')}>
                    <td className="px-3 py-2 text-gray-l">{r.pos}</td>
                    <td className="px-3 py-2">
                      <span className="block font-medium text-cream">{r.name}</span>
                      <span className="block truncate text-xs text-gray-l">{r.uids.map(names.name).join(', ')}</span>
                    </td>
                    <td className={'px-3 py-2 text-right text-base font-semibold ' + (r.thru && r.toPar < 0 ? 'text-up' : '')}>{r.thru ? toPar(r.toPar) : '—'}</td>
                    <td className="px-3 py-2 text-right text-gray-l">{r.thru === c.par.length ? 'F' : r.thru || '—'}</td>
                  </tr>
                  {open === r.id && (
                    <tr className="bg-bg3/50">
                      <td colSpan={4} className="flex flex-col gap-3 px-3 py-3">
                        {f === 'scramble' ? (
                          <HoleGrid card={cards[teamCardId(g)] ?? emptyCard(teamCardId(g), c)} course={c} ch={balls[0].ch} />
                        ) : (
                          g.uids.map((u, k) => (
                            <div key={u}>
                              <p className="mb-1 text-xs text-gray-l">{names.name(u)}</p>
                              <HoleGrid card={cards[u] ?? emptyCard(u, c)} course={c} ch={balls[k].ch} />
                            </div>
                          ))
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        <p className="border-t border-line px-3 py-2 text-xs text-gray-l">{count} A hole counts once every {f === 'scramble' ? 'team' : 'golfer in the team'} has a score. Tap a team for its cards.</p>
      </div>
    </div>
  );
}

export function SkinsBoard({ e, cards, names, me }: { e: EventDoc; cards: Record<string, Card>; names: Names; me: string }) {
  const c = e.course;
  const all = e.memberUids.map((u) => cards[u] ?? emptyCard(u, c));
  const r = skins(all, c, e.handicaps, e.opts.carry);
  const rows = rank(all.map((x) => ({ uid: x.uid, thru: cardLine(x, c, false).thru, won: r.won[x.uid] ?? 0 })), (x) => -x.won, (x) => x.thru);
  const first = (u: string) => names.name(u).split(' ')[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="card overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead className="bg-bg3 text-left text-gray-l">
            <tr>
              <th className="w-14 px-3 py-2 font-medium">Pos</th>
              <th className="px-3 py-2 font-medium">Golfer</th>
              <th className="px-3 py-2 text-right font-medium">Skins</th>
              <th className="px-3 py-2 text-right font-medium">Thru</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((x) => (
              <tr key={x.uid} className={x.uid === me ? 'bg-tint' : ''}>
                <td className="px-3 py-2 text-gray-l">{x.pos}</td>
                <td className="px-3 py-2"><Player uid={x.uid} names={names} /></td>
                <td className="px-3 py-2 text-right text-base font-semibold">{x.won}</td>
                <td className="px-3 py-2 text-right text-gray-l">{x.thru === c.par.length ? 'F' : x.thru || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card p-3">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-9">
          {c.par.map((_, i) => {
            const h = r.holes[i];
            return (
              <div key={i} className={'rounded-lg border px-2 py-1.5 text-center ' + (h?.winner ? 'border-gold-d bg-tint' : 'border-line')}>
                <p className="text-xs text-gray-l">Hole {i + 1}</p>
                <p className="truncate text-sm font-medium">{!h ? '·' : h.winner ? first(h.winner) : e.opts.carry ? 'Carried' : 'Tied'}</p>
                {h?.winner && h.value > 1 && <p className="text-xs text-gray-l">{h.value} skins</p>}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-gray-l">
          {r.pot > 0 && (r.holes.length < c.par.length ? r.pot + ' skin' + (r.pot > 1 ? 's' : '') + ' carried to hole ' + (r.holes.length + 1) + '. ' : r.pot + ' skin' + (r.pot > 1 ? 's' : '') + ' left unclaimed. ')}
          A hole is settled once every golfer has a score{e.handicaps ? ', on net scores' : ''}.
        </p>
      </div>
    </div>
  );
}

export function RyderBoard({ e, cards, names, me }: { e: EventDoc; cards: Record<string, Card>; names: Names; me: string }) {
  const rc = e.ryder;
  if (!rc || !rc.matches.length) return <Empty>Matches appear once the host picks the teams and sets the matches.</Empty>;
  const p = ryderPoints(rc, cards, e.course, e.handicaps);
  const side = (uids: string[]) => uids.map(names.name).join(' & ') || '—';

  return (
    <div className="flex flex-col gap-4">
      <div className="card grid grid-cols-[1fr_auto_1fr] items-center gap-4 p-5 text-center">
        {[0, 1].map((k) => (
          <div key={k} className={k ? 'order-3' : ''}>
            <p className="font-display text-xl" style={{ color: TEAM_COLORS[k] }}>{rc.teams[k]}</p>
            <p className="font-display text-5xl tabular-nums text-cream">{pts(p.points[k])}</p>
            {p.projected[k] !== p.points[k] && <p className="text-xs text-gray-l">{pts(p.projected[k])} projected</p>}
          </div>
        ))}
        <p className="order-2 text-sm text-gray-l">{pts(p.toWin)} to win</p>
      </div>
      {rc.sessions.map((s) => {
        const list = p.results.filter((x) => x.m.session === s.id);
        if (!list.length) return null;
        return (
          <section key={s.id} className="flex flex-col gap-2">
            <h3 className="text-sm text-gray-l">{s.name} · {SESSION_KINDS[s.kind].label}</h3>
            {list.map(({ m, s: st }) => (
              <div key={m.id} className={'card grid grid-cols-[1fr_auto_1fr] items-center gap-3 p-3 ' + ([...m.a, ...m.b].includes(me) ? 'border-gold-d' : '')}>
                <span className={'min-w-0 truncate ' + (st.up > 0 ? 'font-semibold text-cream' : 'text-gray-l')}>{side(m.a)}</span>
                <span className="rounded-md px-3 py-1 text-center text-sm font-semibold tabular-nums text-white" style={{ background: st.up > 0 ? TEAM_COLORS[0] : st.up < 0 ? TEAM_COLORS[1] : 'var(--bg3)', color: st.up ? '#fff' : 'var(--cream)' }}>{st.label}</span>
                <span className={'min-w-0 truncate text-right ' + (st.up < 0 ? 'font-semibold text-cream' : 'text-gray-l')}>{side(m.b)}</span>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
