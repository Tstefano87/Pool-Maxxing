import { useEffect, useState } from 'react';
import { Alert, Button, IconButton, MenuItem, TextField } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { authMessage } from '../hooks/useAuth';
import { parseHandicapIndex } from '../domain/profile';
import { saveCard, type EventDoc } from './events';
import { ballHandicap, kindOf, matchBalls, scrambleHandicap, SESSION_KINDS, teamCardId } from './formats';
import { emptyCard } from './Leaderboard';
import { cardLine, courseHandicap, fitCard, strokesOn, toPar, type Card, type Course } from './scoring';

/** Whose cards this account can keep: the host anyone's, others their own and their group's. */
export function scorableUids(e: EventDoc, me: string) {
  if (me === e.hostUid) return e.memberUids;
  return e.memberUids.filter((u) => u === me || e.scorers[u] === me);
}

/** A card this account can keep. `golfer`: a golfer's own card (with their handicap index);
 *  otherwise a shared card (a scramble team or a Ryder Cup ball). `set`: the match or group it's kept with. */
export type Target = { id: string; label: string; ch: number; golfer: boolean; set?: string };

export function entryTargets(e: EventDoc, cards: Record<string, Card>, me: string, name: (u: string) => string): Target[] {
  const host = me === e.hostUid;
  const ch = (u: string) => (e.handicaps ? courseHandicap(cards[u]?.index ?? null, e.course) : 0);
  if (e.format === 'scramble')
    return e.groups
      .filter((g) => g.uids.length && (host || g.uids.includes(me)))
      .map((g) => ({ id: teamCardId(g), label: g.name, ch: scrambleHandicap(g.uids.map(ch)), golfer: false }));
  if (e.format === 'ryder' && e.ryder) {
    const r = e.ryder;
    return r.matches
      .filter((m) => host || [...m.a, ...m.b].includes(me))
      .flatMap((m) => {
        const kind = kindOf(r, m);
        const s = r.sessions.find((x) => x.id === m.session);
        const set = (s?.name ?? SESSION_KINDS[kind].label) + ': ' + (m.a.map(name).join(' & ') || '—') + ' v ' + (m.b.map(name).join(' & ') || '—');
        return matchBalls(m, kind).map((b) => ({ id: b.id, label: b.uids.map(name).join(' & ') || '—', ch: ballHandicap(kind, b.uids.map(ch)), golfer: false, set }));
      });
  }
  const pctOf = e.format === 'bestball' ? 0.85 : 1;
  // With groups, the host and scorers keep one group at a time.
  const groupOf = (u: string) => (e.groups.length ? e.groups.find((g) => g.uids.includes(u))?.name ?? 'Not in a group' : undefined);
  return scorableUids(e, me).map((u) => ({ id: u, label: u === me ? 'You' : name(u), ch: Math.round(ch(u) * pctOf), golfer: true, set: groupOf(u) }));
}

const LABEL: Record<number, string> = { [-3]: 'Albatross', [-2]: 'Eagle', [-1]: 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double', 3: 'Triple' };

export function ScoreEntry({ e, cards, me, name }: { e: EventDoc; cards: Record<string, Card>; me: string; name: (uid: string) => string }) {
  const c = e.course;
  const n = c.par.length;
  const isHost = me === e.hostUid;
  const targets = entryTargets(e, cards, me, name);
  const sets = [...new Set(targets.flatMap((t) => (t.set ? [t.set] : [])))];
  const [pick, setPick] = useState(() => targets.find((t) => t.id === me)?.set ?? sets[0]);
  const set = pick && sets.includes(pick) ? pick : sets[0];
  const rows = targets.filter((t) => t.set === set);
  const cardOf = (id: string): Card => fitCard(cards[id] ?? emptyCard(id, c), c);
  // Open on the first hole someone on this screen hasn't scored.
  const firstOpen = () => Math.max(0, c.par.findIndex((_, h) => rows.some((t) => !cardOf(t.id).strokes[h])));
  const [hole, setHole] = useState(firstOpen);
  const [err, setErr] = useState('');
  useEffect(() => setHole(firstOpen()), [set]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!targets.length) return <p className="card px-4 py-8 text-center text-gray-l">You're following this tournament. Golfers and their group scorers enter the scores.</p>;
  if (e.status !== 'live' && !isHost)
    return <p className="card px-4 py-8 text-center text-gray-l">{e.status === 'open' ? 'Scoring opens when the host starts the round.' : 'The round is final. Ask the host to fix any score.'}</p>;

  const save = (next: Card) => {
    setErr('');
    saveCard(e.id, next, me).catch((x) => setErr(authMessage(x)));
  };
  const setStroke = (id: string, s: number) => {
    const card = cardOf(id);
    save({ ...card, strokes: card.strokes.map((v, i) => (i === hole ? s : v)) });
  };
  const par = c.par[hole];
  // Handicap index: a golfer or the host sets it on a golfer's card; on a shared card you set your own.
  const indexOwners = rows.some((t) => t.golfer)
    ? rows.filter((t) => t.golfer && (t.id === me || isHost)).map((t) => t.id)
    : e.memberUids.includes(me) ? [me] : [];

  return (
    <div className="flex flex-col gap-4">
      {sets.length > 1 && (
        <TextField select size="small" label={e.format === 'ryder' ? 'Match' : 'Group'} value={set} onChange={(x) => setPick(x.target.value)}>
          {sets.map((x) => <MenuItem key={x} value={x}>{x}</MenuItem>)}
        </TextField>
      )}
      {sets.length === 1 && <p className="text-sm text-gray-l">{set}</p>}
      {isHost && e.status !== 'live' && <Alert severity="info" variant="outlined">As host you can edit cards before and after the round. Golfers enter scores while it's live.</Alert>}
      {err && <Alert severity="error" variant="outlined">{err}</Alert>}

      <div className="card">
        <div className="flex items-center gap-2 border-b border-line px-2 py-3">
          <IconButton aria-label="Previous hole" disabled={hole === 0} onClick={() => setHole(hole - 1)}><ChevronLeftRounded /></IconButton>
          <div className="flex-1 text-center">
            <p className="font-display text-4xl leading-none text-cream">Hole {hole + 1}</p>
            <p className="mt-1 text-sm text-gray-l">Par {par} · index {c.hcp[hole]}{c.yards ? ' · ' + c.yards[hole] + ' yds' : ''}</p>
          </div>
          <IconButton aria-label="Next hole" disabled={hole === n - 1} onClick={() => setHole(hole + 1)}><ChevronRightRounded /></IconButton>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((t) => {
            const card = cardOf(t.id);
            const s = card.strokes[hole];
            const line = cardLine(card, c, e.handicaps, t.ch);
            const dots = e.handicaps ? strokesOn(hole, t.ch, c) : 0;
            return (
              <li key={t.id} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {t.label}
                    {dots > 0 && <span className="ml-1 text-gold" title={dots + ' handicap stroke' + (dots > 1 ? 's' : '') + ' here'}>{'•'.repeat(dots)}</span>}
                  </p>
                  <p className="text-xs tabular-nums text-gray-l">
                    {line.thru ? 'Thru ' + line.thru + ' · ' + toPar(line.grossToPar) + (e.handicaps ? ' · net ' + toPar(line.netToPar) : '') + (e.format === 'stableford' ? ' · ' + line.points + ' pts' : '') : 'No holes yet'}
                    {s > 0 && <button type="button" className="ml-2 underline" onClick={() => setStroke(t.id, 0)}>Clear</button>}
                  </p>
                </div>
                <IconButton aria-label={'One fewer stroke for ' + t.label} disabled={s === 1} onClick={() => setStroke(t.id, s ? s - 1 : par - 1)}><RemoveRounded /></IconButton>
                <button
                  type="button"
                  onClick={() => !s && setStroke(t.id, par)}
                  aria-label={s ? t.label + ': ' + s : 'Give ' + t.label + ' par'}
                  className={'flex h-16 w-16 flex-col items-center justify-center rounded-lg border tabular-nums focus-visible:outline-2 focus-visible:outline-gold ' + (s ? 'border-gold bg-green text-white' : 'border-dashed border-line text-gray-l hover:bg-tint-hi')}
                >
                  <span className="text-2xl font-semibold leading-none">{s || par}</span>
                  <span className={'mt-1 text-[11px] leading-none ' + (s ? 'text-white/80' : '')}>{s ? LABEL[s - par] ?? '+' + (s - par) : 'Tap for par'}</span>
                </button>
                <IconButton aria-label={'One more stroke for ' + t.label} onClick={() => setStroke(t.id, s ? s + 1 : par + 1)}><AddRounded /></IconButton>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-2 border-t border-line p-3">
          <TextField select size="small" label="Hole" value={hole} onChange={(x) => setHole(Number(x.target.value))} sx={{ width: 96 }}>
            {c.par.map((_, i) => (
              <MenuItem key={i} value={i}>{i + 1}{rows.every((t) => cardOf(t.id).strokes[i]) ? ' ✓' : ''}</MenuItem>
            ))}
          </TextField>
          <Button variant="contained" size="large" sx={{ flex: 1 }} disabled={hole === n - 1} endIcon={<ChevronRightRounded />} onClick={() => setHole(hole + 1)}>
            {hole === n - 1 ? 'Last hole' : 'Next hole'}
          </Button>
        </div>
      </div>

      {e.handicaps && indexOwners.length > 0 && <IndexBox key={indexOwners.join()} owners={indexOwners} me={me} name={(u) => rows.find((t) => t.id === u)?.label ?? name(u)} cardOf={cardOf} course={c} save={save} setErr={setErr} />}
    </div>
  );
}

function IndexBox({ owners, me, name, cardOf, course, save, setErr }: {
  owners: string[]; me: string; name: (u: string) => string; cardOf: (u: string) => Card; course: Course; save: (c: Card) => void; setErr: (s: string) => void;
}) {
  const [who, setWho] = useState(owners.includes(me) ? me : owners[0]);
  const card = cardOf(who);
  const [text, setText] = useState(card.index == null ? '' : String(card.index));
  const choose = (u: string) => {
    setWho(u);
    const i = cardOf(u).index;
    setText(i == null ? '' : String(i));
  };
  const commit = () => {
    const v = parseHandicapIndex(text);
    if (v === undefined) return setErr('A handicap index is between -10 and 54.');
    if (v !== card.index) save({ ...card, index: v });
  };
  return (
    <div className="card flex flex-wrap items-end gap-3 p-4">
      {owners.length > 1 && (
        <TextField select size="small" label="Golfer" value={who} onChange={(x) => choose(x.target.value)} sx={{ minWidth: 160 }}>
          {owners.map((u) => <MenuItem key={u} value={u}>{name(u)}</MenuItem>)}
        </TextField>
      )}
      <TextField
        size="small" value={text}
        onChange={(x) => setText(x.target.value.replace(/[^\d.+-]/g, '').slice(0, 5))}
        onBlur={commit}
        label={who === me ? 'Your handicap index' : 'Handicap index'}
        helperText="Taken from the profile when the round starts. Saved when you leave the box."
      />
      <p className="pb-6 text-sm text-gray-l">Course handicap {card.index == null ? '—' : courseHandicap(card.index, course)} on these tees</p>
    </div>
  );
}
