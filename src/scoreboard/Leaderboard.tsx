import { Fragment, useState } from 'react';
import { Avatar } from '../components/Avatar';
import type { Profile } from '../domain/profile';
import { RyderBoard, SkinsBoard, TeamBoard } from './Boards';
import type { EventDoc } from './events';
import { courseHandicap, leaderboard, matches, strokesOn, toPar, type Card, type Course } from './scoring';

export type Names = { name: (uid: string) => string; byUid: Record<string, Profile | null> };
export const emptyCard = (uid: string, c: Course): Card => ({ uid, index: null, strokes: Array(c.par.length).fill(0) });

/** Score shape by result: circle under par, square over, as on a printed card. */
export function strokeShape(s: number, par: number) {
  const d = s - par;
  return (d <= -2 ? 'rounded-full ring-2 ring-up' : d === -1 ? 'rounded-full ring-1 ring-up' : d === 1 ? 'ring-1 ring-gray' : d >= 2 ? 'ring-2 ring-gray' : '') + (d < 0 ? ' text-up' : '');
}

function Stroke({ s, par }: { s: number; par: number }) {
  if (!s) return <span className="text-gray">·</span>;
  return <span className={'inline-flex h-6 w-6 items-center justify-center ' + strokeShape(s, par)}>{s}</span>;
}

/** One golfer's card: par, strokes, and the holes they get a stroke on. */
export function HoleGrid({ card, course, ch }: { card: Card; course: Course; ch: number }) {
  const n = course.par.length;
  const halves = n === 18 ? [[0, 9], [9, 18]] : [[0, 9]];
  return (
    <div className="flex flex-col gap-2 overflow-x-auto">
      {halves.map(([a, b]) => {
        const holes = course.par.slice(a, b).map((_, k) => a + k);
        const out = holes.reduce((t, i) => t + (card.strokes[i] || 0), 0);
        return (
          <table key={a} className="w-full min-w-[32rem] table-fixed text-center text-sm tabular-nums">
            <tbody>
              <tr className="text-gray-l">
                <th className="w-16 py-1 text-left font-medium">Hole</th>
                {holes.map((i) => <th key={i} className="font-medium">{i + 1}</th>)}
                <th className="w-12 font-medium">{a ? 'In' : n === 18 ? 'Out' : 'Total'}</th>
              </tr>
              <tr className="text-gray-l">
                <th className="py-1 text-left font-medium">Par</th>
                {holes.map((i) => <td key={i}>{course.par[i]}{strokesOn(i, ch, course) > 0 && <sup className="ml-px text-gold">•</sup>}</td>)}
                <td>{holes.reduce((t, i) => t + course.par[i], 0)}</td>
              </tr>
              <tr>
                <th className="py-1 text-left font-medium text-gray-l">Score</th>
                {holes.map((i) => <td key={i}><Stroke s={card.strokes[i] || 0} par={course.par[i]} /></td>)}
                <td className="font-semibold">{out || ''}</td>
              </tr>
            </tbody>
          </table>
        );
      })}
      {ch > 0 && <p className="text-xs text-gray-l"><span className="text-gold">•</span> a handicap stroke on this hole</p>}
    </div>
  );
}

export function Player({ uid, names }: { uid: string; names: Names }) {
  const p = names.byUid[uid];
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={names.name(uid)} photo={p?.photoUrl} size={28} border="var(--border)" />
      <span className="truncate">{names.name(uid)}</span>
    </span>
  );
}

export function Leaderboard({ e, cards, names, me }: { e: EventDoc; cards: Record<string, Card>; names: Names; me: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const c = e.course;
  const all = e.memberUids.map((u) => cards[u] ?? emptyCard(u, c));

  if (!e.memberUids.length) return <p className="card px-4 py-10 text-center text-gray-l">No golfers yet. The leaderboard fills in as golfers join and enter scores.</p>;

  if (e.format === 'ryder') return <RyderBoard e={e} cards={cards} names={names} me={me} />;
  if (e.format === 'bestball' || e.format === 'scramble') return <TeamBoard e={e} cards={cards} names={names} me={me} />;
  if (e.format === 'skins') return <SkinsBoard e={e} cards={cards} names={names} me={me} />;

  if (e.format === 'match') {
    const ms = matches(e.groups, Object.fromEntries(all.map((x) => [x.uid, x])), c, e.handicaps);
    const paired = new Set(ms.flatMap((m) => [m.a, m.b]));
    const loose = e.memberUids.filter((u) => !paired.has(u));
    return (
      <div className="flex flex-col gap-3">
        {!ms.length && <p className="card px-4 py-6 text-gray-l">Matches appear once the host puts golfers in groups of 2 or 4 (1 plays 2, 3 plays 4).</p>}
        {ms.map((m) => (
          <div key={m.a + m.b} className={'card grid grid-cols-[1fr_auto_1fr] items-center gap-3 p-4 ' + (m.a === me || m.b === me ? 'border-gold-d' : '')}>
            <span className={m.up > 0 ? 'font-semibold text-cream' : 'text-gray-l'}><Player uid={m.a} names={names} /></span>
            <span className={'rounded-md px-3 py-1 text-center text-sm font-semibold tabular-nums ' + (m.done ? 'bg-green text-white' : 'bg-bg3')}>{m.label}</span>
            <span className={'justify-self-end ' + (m.up < 0 ? 'font-semibold text-cream' : 'text-gray-l')}><Player uid={m.b} names={names} /></span>
          </div>
        ))}
        {loose.length > 0 && ms.length > 0 && <p className="text-sm text-gray-l">Not in a match: {loose.map(names.name).join(', ')}</p>}
      </div>
    );
  }

  const rows = leaderboard(e.format, all, c, e.handicaps);
  const points = e.format === 'stableford';
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead className="bg-bg3 text-left text-gray-l">
          <tr>
            <th className="w-14 px-3 py-2 font-medium">Pos</th>
            <th className="px-3 py-2 font-medium">Golfer</th>
            <th className="px-3 py-2 text-right font-medium">{points ? 'Points' : e.handicaps ? 'Net' : 'To par'}</th>
            <th className="px-3 py-2 text-right font-medium">Thru</th>
            <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Gross</th>
            {e.handicaps && <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Hcp</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => {
            const score = points ? String(r.points) : r.thru ? toPar(e.handicaps ? r.netToPar : r.grossToPar) : '—';
            const neg = !points && r.thru > 0 && (e.handicaps ? r.netToPar : r.grossToPar) < 0;
            return (
              <Fragment key={r.uid}>
                <tr
                  onClick={() => setOpen(open === r.uid ? null : r.uid)}
                  className={'cursor-pointer transition-colors hover:bg-tint-hi ' + (r.uid === me ? 'bg-tint' : '')}
                  aria-expanded={open === r.uid}
                >
                  <td className="px-3 py-2 text-gray-l">{r.pos}</td>
                  <td className="px-3 py-2"><Player uid={r.uid} names={names} /></td>
                  <td className={'px-3 py-2 text-right text-base font-semibold ' + (neg ? 'text-up' : '')}>{score}</td>
                  <td className="px-3 py-2 text-right text-gray-l">{r.thru === c.par.length ? 'F' : r.thru || '—'}</td>
                  <td className="hidden px-3 py-2 text-right text-gray-l sm:table-cell">{r.gross || '—'}</td>
                  {e.handicaps && <td className="hidden px-3 py-2 text-right text-gray-l sm:table-cell">{cards[r.uid]?.index == null ? '—' : r.ch}</td>}
                </tr>
                {open === r.uid && (
                  <tr className="bg-bg3/50">
                    <td colSpan={6} className="px-3 py-3">
                      <HoleGrid card={all.find((x) => x.uid === r.uid)!} course={c} ch={e.handicaps ? courseHandicap(cards[r.uid]?.index ?? null, c) : 0} />
                      {e.handicaps && (
                        <p className="mt-2 text-xs text-gray-l">
                          Gross {r.gross} ({toPar(r.grossToPar)}) · course handicap {r.ch} · net {r.net} ({toPar(r.netToPar)}){points ? ' · ' + r.points + ' points' : ''}
                        </p>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-line px-3 py-2 text-xs text-gray-l">Tap a golfer for their card. Scores update live as they're entered.</p>
    </div>
  );
}

