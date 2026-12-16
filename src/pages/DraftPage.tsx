import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  TextField,
} from '@mui/material';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ShuffleRounded from '@mui/icons-material/ShuffleRounded';
import { PageHeader } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import ComingSoonPage from './ComingSoonPage';
import { authMessage, useAuth } from '../hooks/useAuth';
import { CLASSIC, usePool } from '../hooks/usePool';
import { memberNames, onTheClock, type DraftDoc } from '../domain/hostedState';
import { DRAFT_TYPES, shuffle } from '../domain/poolSetup';
import { normName } from '../domain/format';
import { makePick, startDraft, type HostedPool } from '../lib/pools';

const when = (d: Date) =>
  d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** One golfer per line (or comma separated), trimmed, duplicates dropped. */
function parseField(text: string) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\n,]/)) {
    const n = raw.trim().replace(/\s+/g, ' ');
    if (n && n.length <= 80 && !seen.has(normName(n))) {
      seen.add(normName(n));
      out.push(n);
    }
  }
  return out;
}

export default function DraftPage() {
  const { currentId, hosted, draft } = usePool();
  if (currentId === CLASSIC || !hosted) return <ComingSoonPage title="Draft Room" what="The classic pool's draft room" />;
  return draft ? <DraftBoard p={hosted} d={draft} /> : <DraftSetup p={hosted} />;
}

function useNames(uids: string[]) {
  const { profiles } = usePool();
  return useMemo(() => memberNames(uids, profiles), [uids, profiles]);
}

function DraftSetup({ p }: { p: HostedPool }) {
  const { session } = useAuth();
  const { eventDoc, profiles } = usePool();
  const isHost = session?.uid === p.hostUid;
  const teamSize = p.scoring.teamSize ?? 6;
  const [order, setOrder] = useState<string[]>(p.memberUids);
  // Keep the arranged order in step with people joining or leaving.
  const shown = [...order.filter((u) => p.memberUids.includes(u)), ...p.memberUids.filter((u) => !order.includes(u))];
  const names = useNames(shown);
  const [fieldText, setFieldText] = useState(() => (eventDoc?.field ?? []).join('\n'));
  // The event's field can arrive after the page opens; fill the box once if it's still empty.
  useEffect(() => {
    if (eventDoc?.field?.length) setFieldText((t) => t || eventDoc.field!.join('\n'));
  }, [eventDoc]);
  const field = parseField(fieldText);
  const need = shown.length * teamSize;
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const hostName = names[p.hostUid] ?? 'The host';

  const move = (i: number, by: number) => {
    const next = [...shown];
    const j = i + by;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  };

  async function start() {
    setConfirm(false);
    setBusy(true);
    setErr('');
    try {
      await startDraft(p, p.draftOrder === 'random' ? shuffle(shown) : shown, field);
    } catch (e) {
      setErr(authMessage(e));
      setBusy(false);
    }
  }

  const canStart = shown.length >= 2 && field.length >= need;

  return (
    <section className="max-w-4xl">
      <PageHeader
        eyebrow={p.eventName}
        title="Draft"
        sub={`${DRAFT_TYPES[p.draftType].label} draft · ${teamSize} rounds · scheduled for ${when(p.draftAt)}`}
      />

      {!isHost && (
        <Alert severity="info" variant="outlined" sx={{ mb: 3 }}>
          Waiting for {hostName} to start the draft. It's scheduled for {when(p.draftAt)}; this page updates by itself.
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="card">
          <div className="card-hd">
            <h2>Draft order</h2>
            <span className="text-sm text-gray-l">{shown.length} {shown.length === 1 ? 'member' : 'members'}</span>
          </div>
          {p.draftOrder === 'random' && (
            <p className="flex items-center gap-1.5 border-b border-line px-4 py-2.5 text-sm text-gray-l">
              <ShuffleRounded fontSize="inherit" /> Shuffled when the draft starts.
            </p>
          )}
          <ol className="divide-y divide-line">
            {shown.map((u, i) => {
              const pr = profiles?.find((x) => x.uid === u);
              return (
                <li key={u} className="flex items-center gap-3 px-4 py-2">
                  <span className="w-6 text-right font-mono text-gray-l">{p.draftOrder === 'random' ? '·' : i + 1}</span>
                  <Avatar name={names[u]} photo={pr?.photoUrl} size={32} border="var(--border)" />
                  <span className="min-w-0 flex-1 truncate">{names[u]}</span>
                  {u === p.hostUid && <Chip size="small" label="Host" variant="outlined" color="secondary" />}
                  {isHost && p.draftOrder === 'host' && (
                    <span className="flex">
                      <IconButton size="small" aria-label={`Move ${names[u]} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUpwardRounded fontSize="small" />
                      </IconButton>
                      <IconButton size="small" aria-label={`Move ${names[u]} down`} disabled={i === shown.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDownwardRounded fontSize="small" />
                      </IconButton>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="card">
          <div className="card-hd">
            <h2>Field</h2>
            <span className={'text-sm ' + (field.length >= need ? 'text-gray-l' : 'text-red-l')}>
              {field.length} golfers · {need} needed
            </span>
          </div>
          <div className="p-4">
            {isHost ? (
              <TextField
                label="Golfers who can be drafted"
                multiline
                minRows={10}
                maxRows={18}
                value={fieldText}
                onChange={(e) => setFieldText(e.target.value)}
                placeholder={'Scottie Scheffler\nRory McIlroy\nXander Schauffele'}
                helperText={
                  eventDoc?.field?.length
                    ? 'Filled in from the tournament field. Edit it if you need to.'
                    : 'One golfer per line. Once the live-scores feed is connected, the tournament field will fill this in.'
                }
              />
            ) : field.length ? (
              <p className="text-gray-l">{field.slice(0, 40).join(', ')}{field.length > 40 ? ` and ${field.length - 40} more` : ''}</p>
            ) : (
              <p className="text-gray-l">{hostName} sets the field before starting.</p>
            )}
          </div>
        </div>
      </div>

      {err && <Alert severity="error" variant="outlined" sx={{ mt: 3 }}>{err}</Alert>}

      {isHost && (
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {!canStart && (
            <span className="mr-auto text-sm text-gray-l">
              {shown.length < 2 ? 'You need at least 2 members to draft.' : `Add ${need - field.length} more golfers to the field.`}
            </span>
          )}
          <Button variant="contained" size="large" disabled={!canStart || busy} onClick={() => setConfirm(true)}>
            {busy ? 'Starting…' : 'Start the draft'}
          </Button>
        </div>
      )}

      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>Start the draft now?</DialogTitle>
        <DialogContent>
          Joining closes and the {p.draftOrder === 'random' ? 'order is shuffled and' : 'order is'} locked. {shown.length} teams will
          each draft {teamSize} golfers.
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setConfirm(false)}>Not yet</Button>
          <Button variant="contained" onClick={start}>Start the draft</Button>
        </DialogActions>
      </Dialog>
    </section>
  );
}

function DraftBoard({ p, d }: { p: HostedPool; d: DraftDoc }) {
  const { session } = useAuth();
  const { profiles } = usePool();
  const names = useNames(d.order);
  const clock = onTheClock(d);
  const isHost = session?.uid === p.hostUid;
  const myTurn = !!clock && clock.uid === session?.uid;
  const canPick = !!clock && (myTurn || isHost);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');

  const taken = new Set(d.taken);
  const available = d.field.filter((g) => !taken.has(g) && (!q || normName(g).includes(normName(q))));

  async function pick(g: string) {
    setBusy(g);
    setErr('');
    try {
      await makePick(p.id, g);
      setQ('');
    } catch (e) {
      setErr(authMessage(e));
    }
    setBusy(null);
  }

  return (
    <section>
      <PageHeader
        eyebrow={p.eventName}
        title="Draft"
        sub={`${DRAFT_TYPES[d.draftType].label} draft · ${d.teamSize} rounds · ${d.order.length} teams`}
      />

      {clock ? (
        <div className={'card mb-5 flex flex-wrap items-center gap-4 p-4 ' + (myTurn ? 'border-green ring-1 ring-green' : '')}>
          <Avatar name={names[clock.uid]} photo={profiles?.find((x) => x.uid === clock.uid)?.photoUrl} size={48} border="var(--gold)" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-3xl leading-tight text-cream">
              {myTurn ? "You're on the clock" : `${names[clock.uid]} is on the clock`}
            </p>
            <p className="text-gray-l">
              Pick {clock.pick} of {clock.total} · Round {clock.round}
              {!myTurn && isHost && ' · As host you can pick for them'}
            </p>
          </div>
        </div>
      ) : (
        <Alert severity="success" variant="outlined" sx={{ mb: 3 }} action={<Button component={RouterLink} to="/" color="inherit">See standings</Button>}>
          The draft is complete. Standings update as scores come in.
        </Alert>
      )}

      {err && <Alert severity="error" variant="outlined" sx={{ mb: 3 }}>{err}</Alert>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {clock && (
          <div className="card self-start">
            <div className="card-hd"><h2>Available</h2><span className="text-sm text-gray-l">{d.field.length - d.taken.length} left</span></div>
            <div className="border-b border-line p-3">
              <TextField
                size="small"
                placeholder="Search golfers"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }}
              />
            </div>
            <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
              {available.map((g) => (
                <li key={g} className="flex items-center justify-between gap-3 px-4 py-2">
                  <span className="min-w-0 truncate">{g}</span>
                  <Button
                    size="small"
                    variant={myTurn ? 'contained' : 'outlined'}
                    disabled={!canPick || busy !== null}
                    onClick={() => pick(g)}
                  >
                    {busy === g ? 'Drafting…' : myTurn || !isHost ? 'Draft' : `Draft for ${names[clock.uid].split(' ')[0]}`}
                  </Button>
                </li>
              ))}
              {!available.length && <li className="px-4 py-6 text-center text-gray-l">No golfers match.</li>}
            </ul>
          </div>
        )}

        <div className={'grid gap-3 self-start sm:grid-cols-2 ' + (clock ? '' : 'lg:col-span-2 xl:grid-cols-3')}>
          {d.order.map((u) => {
            const picks = d.picks.filter((x) => x.uid === u);
            const pr = profiles?.find((x) => x.uid === u);
            return (
              <div key={u} className={'card ' + (clock?.uid === u ? 'border-green' : '')}>
                <div className="flex items-center gap-2.5 border-b border-line bg-bg3 px-3 py-2">
                  <Avatar name={names[u]} photo={pr?.photoUrl} size={28} border="var(--border)" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{names[u]}</span>
                  {u === session?.uid && <Chip size="small" label="You" variant="outlined" color="secondary" />}
                </div>
                <ol className="px-3 py-2 text-sm">
                  {Array.from({ length: d.teamSize }, (_, i) => (
                    <li key={i} className="flex gap-2 py-0.5">
                      <span className="w-4 text-right font-mono text-gray">{i + 1}</span>
                      <span className={picks[i] ? 'text-cream' : 'text-gray'}>{picks[i]?.golfer ?? '—'}</span>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
