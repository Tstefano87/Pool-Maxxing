import { useEffect, useState } from 'react';
import { Alert, Button, Chip, IconButton, MenuItem, TextField } from '@mui/material';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { authMessage } from '../hooks/useAuth';
import { saveCard, type EventDoc } from './events';
import { ballHandicap, kindOf, matchBalls, scrambleHandicap, SESSION_KINDS, teamCardId } from './formats';
import { emptyCard, HoleGrid } from './Leaderboard';
import { cardLine, courseHandicap, fitCard, toPar, type Card } from './scoring';

/** Whose cards this account can keep: the host anyone's, others their own and their group's. */
export function scorableUids(e: EventDoc, me: string) {
  if (me === e.hostUid) return e.memberUids;
  return e.memberUids.filter((u) => u === me || e.scorers[u] === me);
}

/** A card this account can keep. `golfer`: a golfer's own card (with their handicap index);
 *  otherwise a shared card (a scramble team or a Ryder Cup ball). `set` groups a match's balls. */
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
  return scorableUids(e, me).map((u) => ({ id: u, label: u === me ? 'You' : name(u), ch: Math.round(ch(u) * pctOf), golfer: true }));
}

const LABEL: Record<number, string> = { [-3]: 'Albatross', [-2]: 'Eagle', [-1]: 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double', 3: 'Triple' };

export function ScoreEntry({ e, cards, me, name }: { e: EventDoc; cards: Record<string, Card>; me: string; name: (uid: string) => string }) {
  const c = e.course;
  const n = c.par.length;
  const targets = entryTargets(e, cards, me, name);
  const sets = [...new Set(targets.flatMap((t) => (t.set ? [t.set] : [])))];
  const [who, setWho] = useState(() => (targets.find((t) => t.id === me) ?? targets[0])?.id ?? '');
  const target = targets.find((t) => t.id === who) ?? targets[0];
  const set = target?.set;
  const cardOf = (id: string): Card => fitCard(cards[id] ?? emptyCard(id, c), c);
  const card = cardOf(who);
  // The handicap box edits a golfer card's own index, or yours when keeping a shared card.
  const indexOwner = target?.golfer ? who : e.memberUids.includes(me) ? me : null;
  const ownerCard = indexOwner ? cardOf(indexOwner) : null;
  const firstOpen = () => Math.max(0, card.strokes.findIndex((s) => !s));
  const [hole, setHole] = useState(firstOpen);
  const [err, setErr] = useState('');
  const [indexText, setIndexText] = useState(ownerCard?.index == null ? '' : String(ownerCard.index));
  useEffect(() => {
    setHole(firstOpen());
    setIndexText(ownerCard?.index == null ? '' : String(ownerCard.index));
  }, [who]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!target) return <p className="card px-4 py-8 text-center text-gray-l">You're following this tournament. Golfers and their group scorers enter the scores.</p>;
  const isHost = me === e.hostUid;
  if (e.status !== 'live' && !isHost)
    return <p className="card px-4 py-8 text-center text-gray-l">{e.status === 'open' ? 'Scoring opens when the host starts the round.' : 'The round is final. Ask the host to fix any score.'}</p>;

  const save = (next: Card) => {
    setErr('');
    saveCard(e.id, next, me).catch((x) => setErr(authMessage(x)));
  };
  const setStroke = (s: number, next = true) => {
    save({ ...card, strokes: card.strokes.map((v, i) => (i === hole ? s : v)) });
    if (next && s && hole < n - 1) setHole(hole + 1);
  };
  const canSetIndex = indexOwner === me || (isHost && !!indexOwner);
  const saveIndex = () => {
    const v = indexText.trim() === '' ? null : Math.round(Number(indexText) * 10) / 10;
    if (v != null && (isNaN(v) || v < -10 || v > 54)) return setErr('A handicap index is between -10 and 54.');
    if (ownerCard && v !== ownerCard.index) save({ ...ownerCard, index: v });
  };

  const par = c.par[hole];
  const ch = target.ch;
  const line = cardLine(card, c, e.handicaps, ch);
  const choices = Array.from({ length: 6 }, (_, k) => par - 2 + k).filter((s) => s >= 1);

  return (
    <div className="flex flex-col gap-4">
      {sets.length > 1 && (
        <TextField select size="small" label="Match" value={set} onChange={(x) => setWho(targets.find((t) => t.set === x.target.value)!.id)}>
          {sets.map((x) => <MenuItem key={x} value={x}>{x}</MenuItem>)}
        </TextField>
      )}
      {sets.length === 1 && <p className="text-sm text-gray-l">{set}</p>}
      {targets.filter((t) => t.set === set).length > 1 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Whose card">
          {targets.filter((t) => t.set === set).map((t) => (
            <Chip key={t.id} role="radio" aria-checked={t.id === who} label={t.label} color={t.id === who ? 'secondary' : 'default'} variant={t.id === who ? 'filled' : 'outlined'} onClick={() => setWho(t.id)} />
          ))}
        </div>
      )}
      {!isHost && e.status === 'open' && <Alert severity="info" variant="outlined">The round hasn't started.</Alert>}
      {isHost && e.status !== 'live' && <Alert severity="info" variant="outlined">As host you can edit cards before and after the round. Golfers enter scores while it's live.</Alert>}
      {err && <Alert severity="error" variant="outlined">{err}</Alert>}

      <div className="card">
        <div className="flex items-center gap-2 border-b border-line px-2 py-2">
          <IconButton aria-label="Previous hole" disabled={hole === 0} onClick={() => setHole(hole - 1)}><ChevronLeftRounded /></IconButton>
          <div className="flex-1 text-center">
            <p className="font-display text-3xl leading-none text-cream">Hole {hole + 1}</p>
            <p className="mt-1 text-sm text-gray-l">
              Par {par} · index {c.hcp[hole]}{c.yards ? ' · ' + c.yards[hole] + ' yds' : ''}
            </p>
          </div>
          <IconButton aria-label="Next hole" disabled={hole === n - 1} onClick={() => setHole(hole + 1)}><ChevronRightRounded /></IconButton>
        </div>
        <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-6">
          {choices.map((s) => {
            const on = card.strokes[hole] === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setStroke(s)}
                className={'flex flex-col items-center rounded-lg border py-3 transition-colors focus-visible:outline-2 focus-visible:outline-gold ' + (on ? 'border-gold bg-green text-white' : 'border-line hover:bg-tint-hi')}
              >
                <span className="text-2xl font-semibold tabular-nums">{s}</span>
                <span className={'text-xs ' + (on ? 'text-white/80' : 'text-gray-l')}>{LABEL[s - par] ?? '+' + (s - par)}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-sm">
          <span className="flex items-center gap-1">
            <span className="text-gray-l">Other:</span>
            <IconButton size="small" aria-label="One more stroke" onClick={() => setStroke(Math.max(card.strokes[hole], par + 3) + 1, false)}>+</IconButton>
            {card.strokes[hole] > 0 && <Button size="small" color="inherit" onClick={() => setStroke(0)}>Clear</Button>}
          </span>
          <span className="tabular-nums text-gray-l">
            {line.thru ? 'Thru ' + line.thru + ': ' + line.gross + ' (' + toPar(line.grossToPar) + ')' + (e.handicaps ? ', net ' + toPar(line.netToPar) : '') + (e.format === 'stableford' ? ', ' + line.points + ' pts' : '') : 'No holes entered'}
          </span>
        </div>
      </div>

      <div className="card p-3">
        <HoleGrid card={card} course={c} ch={ch} />
        <div className="mt-2 flex flex-wrap gap-1">
          {c.par.map((_, i) => (
            <button key={i} type="button" onClick={() => setHole(i)} className={'h-8 w-8 rounded text-xs tabular-nums ' + (i === hole ? 'bg-gold text-white' : card.strokes[i] ? 'bg-tint-hi' : 'border border-line text-gray-l')} aria-label={'Go to hole ' + (i + 1)}>
              {i + 1}
            </button>
          ))}
        </div>
      </div>

      {e.handicaps && ownerCard && (
        <div className="card flex flex-wrap items-end gap-3 p-4">
          <TextField
            size="small" value={indexText} disabled={!canSetIndex}
            onChange={(x) => setIndexText(x.target.value.replace(/[^\d.+-]/g, '').slice(0, 5))}
            onBlur={saveIndex}
            label={indexOwner === me ? 'Your handicap index' : 'Handicap index'}
            helperText={canSetIndex ? 'From your handicap service. Saved when you leave the box.' : 'Only the golfer or host sets this.'}
          />
          <p className="pb-6 text-sm text-gray-l">{target.golfer ? 'Course handicap ' + (card.index == null ? '—' : courseHandicap(card.index, c)) + ' on these tees' : 'This card plays off ' + ch + ' (from its golfers\' handicaps)'}</p>
        </div>
      )}
    </div>
  );
}
