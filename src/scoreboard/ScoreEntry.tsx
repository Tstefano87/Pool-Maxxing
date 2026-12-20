import { useEffect, useState } from 'react';
import { Alert, Button, Chip, IconButton, TextField } from '@mui/material';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { authMessage } from '../hooks/useAuth';
import { saveCard, type EventDoc } from './events';
import { HoleGrid } from './Leaderboard';
import { cardLine, courseHandicap, toPar, type Card } from './scoring';

/** Whose cards this account can keep: the host anyone's, others their own and their group's. */
export function scorableUids(e: EventDoc, me: string) {
  if (me === e.hostUid) return e.memberUids;
  return e.memberUids.filter((u) => u === me || e.scorers[u] === me);
}

const LABEL: Record<number, string> = { [-3]: 'Albatross', [-2]: 'Eagle', [-1]: 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double', 3: 'Triple' };

export function ScoreEntry({ e, cards, me, name }: { e: EventDoc; cards: Record<string, Card>; me: string; name: (uid: string) => string }) {
  const c = e.course;
  const n = c.par.length;
  const mine = scorableUids(e, me);
  const [who, setWho] = useState(mine.includes(me) ? me : mine[0]);
  const card: Card = cards[who] ?? { uid: who, index: null, strokes: Array(n).fill(0) };
  const firstOpen = () => Math.max(0, card.strokes.findIndex((s) => !s));
  const [hole, setHole] = useState(firstOpen);
  const [err, setErr] = useState('');
  const [indexText, setIndexText] = useState(card.index == null ? '' : String(card.index));
  useEffect(() => {
    setHole(firstOpen());
    setIndexText(cards[who]?.index == null ? '' : String(cards[who]!.index));
  }, [who]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mine.length) return <p className="card px-4 py-8 text-center text-gray-l">You're following this tournament. Golfers and their group scorers enter the scores.</p>;
  const isHost = me === e.hostUid;
  if (e.status !== 'live' && !isHost)
    return <p className="card px-4 py-8 text-center text-gray-l">{e.status === 'open' ? 'Scoring opens when the host starts the round.' : 'The round is final. Ask the host to fix any score.'}</p>;

  const save = (next: Card) => {
    setErr('');
    saveCard(e.id, next, me).catch((x) => setErr(authMessage(x)));
  };
  const setStroke = (s: number) => {
    save({ ...card, strokes: card.strokes.map((v, i) => (i === hole ? s : v)) });
    if (s && hole < n - 1) setHole(hole + 1);
  };
  const canSetIndex = who === me || isHost;
  const saveIndex = () => {
    const v = indexText.trim() === '' ? null : Math.round(Number(indexText) * 10) / 10;
    if (v != null && (isNaN(v) || v < -10 || v > 54)) return setErr('A handicap index is between -10 and 54.');
    if (v !== card.index) save({ ...card, index: v });
  };

  const par = c.par[hole];
  const line = cardLine(card, c, e.handicaps);
  const ch = e.handicaps ? courseHandicap(card.index, c) : 0;
  const choices = Array.from({ length: 6 }, (_, k) => par - 2 + k).filter((s) => s >= 1);

  return (
    <div className="flex flex-col gap-4">
      {mine.length > 1 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Whose card">
          {mine.map((u) => (
            <Chip key={u} role="radio" aria-checked={u === who} label={u === me ? 'You' : name(u)} color={u === who ? 'secondary' : 'default'} variant={u === who ? 'filled' : 'outlined'} onClick={() => setWho(u)} />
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
            <IconButton size="small" aria-label="One more stroke" onClick={() => setStroke((card.strokes[hole] || par) + 1)}>+</IconButton>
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

      {e.handicaps && (
        <div className="card flex flex-wrap items-end gap-3 p-4">
          <TextField
            size="small" label="Handicap index" value={indexText} disabled={!canSetIndex}
            onChange={(x) => setIndexText(x.target.value.replace(/[^\d.+-]/g, '').slice(0, 5))}
            onBlur={saveIndex}
            helperText={canSetIndex ? 'From your handicap service. Saved when you leave the box.' : 'Only the golfer or host sets this.'}
          />
          <p className="pb-6 text-sm text-gray-l">Course handicap {card.index == null ? '—' : ch} on these tees</p>
        </div>
      )}
    </div>
  );
}
