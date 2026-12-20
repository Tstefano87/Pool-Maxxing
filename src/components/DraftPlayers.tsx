import { useState } from 'react';
import { Button, Chip, FormControlLabel, IconButton, InputAdornment, Switch, TextField, Tooltip } from '@mui/material';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import PlaylistAddCheckRounded from '@mui/icons-material/PlaylistAddCheckRounded';
import PlaylistAddRounded from '@mui/icons-material/PlaylistAddRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { Headshot } from './Headshot';
import { normName } from '../domain/format';
import type { PlayerInfo } from '../domain/espn';

type Props = {
  /** Golfers to list, best first. */
  golfers: string[];
  players: Record<string, PlayerInfo>;
  rankOf: (name: string) => number | null;
  wildCards: Set<string>;
  wildCardLabel: string;
  queue: string[];
  onQueue: (golfer: string) => void;
  /** Draft mode: a reason this golfer can't be drafted now (null = draftable), and the draft action. */
  blocker?: (golfer: string) => string | null;
  onDraft?: (golfer: string) => void;
  draftLabel?: string;
  busy?: string | null;
};

/** The field, best first: search, wild-card filter, add to queue and (in the draft) Draft. */
export function PlayerList({ golfers, players, rankOf, wildCards, wildCardLabel, queue, onQueue, blocker, onDraft, draftLabel = 'Draft', busy }: Props) {
  const [q, setQ] = useState('');
  const [wcOnly, setWcOnly] = useState(false);
  const queued = new Set(queue);
  const shown = golfers.filter((g) => (!q || normName(g).includes(normName(q))) && (!wcOnly || wildCards.has(g)));
  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <TextField
          size="small"
          placeholder="Search golfers"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          sx={{ flex: '1 1 12rem' }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }}
        />
        {wildCards.size > 0 && (
          <Chip
            label={wildCardLabel + ' only'}
            variant={wcOnly ? 'filled' : 'outlined'}
            color={wcOnly ? 'secondary' : 'default'}
            onClick={() => setWcOnly((v) => !v)}
          />
        )}
      </div>
      <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
        {shown.map((g) => {
          const info = players[g];
          const rank = rankOf(g);
          const why = blocker?.(g) ?? null;
          return (
            <li key={g} className="flex items-center gap-3 px-3 py-2">
              <span className="w-10 shrink-0 text-right font-mono text-xs text-gray-l tabular-nums">{rank ? '#' + rank : '—'}</span>
              <Headshot info={info} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{g}</span>
                <span className="flex items-center gap-2 text-xs text-gray-l">
                  {info?.country && <span>{info.country}</span>}
                  {info?.amateur && <span>Amateur</span>}
                  {wildCards.has(g) && <span className="rounded border border-gold-d px-1 text-gold">{wildCardLabel}</span>}
                </span>
              </span>
              <Tooltip title={queued.has(g) ? 'Remove from your queue' : 'Add to your queue'}>
                <IconButton size="small" aria-label={(queued.has(g) ? 'Remove ' : 'Queue ') + g} onClick={() => onQueue(g)}>
                  {queued.has(g) ? <PlaylistAddCheckRounded fontSize="small" color="secondary" /> : <PlaylistAddRounded fontSize="small" />}
                </IconButton>
              </Tooltip>
              {onDraft && (
                <Tooltip title={why ?? ''}>
                  <span>
                    <Button size="small" variant="contained" disabled={!!why || !!busy} onClick={() => onDraft(g)}>
                      {busy === g ? 'Drafting…' : draftLabel}
                    </Button>
                  </span>
                </Tooltip>
              )}
            </li>
          );
        })}
        {!shown.length && <li className="px-4 py-6 text-center text-gray-l">{golfers.length ? 'No golfers match.' : 'The field isn’t set yet.'}</li>}
      </ul>
    </div>
  );
}

/** Your queue in order, with the auto-draft switch. Drafted golfers drop out of it. */
export function QueuePanel({
  queue, taken, auto, onChange, wildCards,
}: {
  queue: string[];
  taken: Set<string>;
  auto: boolean;
  onChange: (next: { queue: string[]; auto: boolean }) => void;
  wildCards: Set<string>;
}) {
  const live = queue.filter((g) => !taken.has(g));
  const move = (i: number, by: number) => {
    const next = [...live];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange({ queue: next, auto });
  };
  return (
    <div>
      <div className="border-b border-line px-4 py-2">
        <FormControlLabel
          control={<Switch checked={auto} onChange={(e) => onChange({ queue: live, auto: e.target.checked })} color="secondary" />}
          label="Auto draft"
        />
        <p className="text-xs text-gray-l">
          {auto
            ? 'Your picks are made for you: the top of your queue, otherwise the best-ranked golfer you can take.'
            : 'Turn on to have your picks made for you when you’re up, even if you’re away.'}
        </p>
      </div>
      <ol className="divide-y divide-line">
        {live.map((g, i) => (
          <li key={g} className="flex items-center gap-2 px-3 py-1.5 text-sm">
            <span className="w-5 text-right font-mono text-gray-l">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate">{g}{wildCards.has(g) && <span className="ml-1.5 text-xs text-gold">WC</span>}</span>
            <IconButton size="small" aria-label={'Move ' + g + ' up'} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUpwardRounded fontSize="small" /></IconButton>
            <IconButton size="small" aria-label={'Move ' + g + ' down'} disabled={i === live.length - 1} onClick={() => move(i, 1)}><ArrowDownwardRounded fontSize="small" /></IconButton>
            <IconButton size="small" aria-label={'Remove ' + g} onClick={() => onChange({ queue: live.filter((x) => x !== g), auto })}><CloseRounded fontSize="small" /></IconButton>
          </li>
        ))}
        {!live.length && <li className="px-4 py-5 text-center text-sm text-gray-l">Add golfers with the queue button to line up your picks.</li>}
      </ol>
    </div>
  );
}
