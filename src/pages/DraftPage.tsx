import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, TextField } from '@mui/material';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import ShuffleRounded from '@mui/icons-material/ShuffleRounded';
import { PageHeader } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { PlayerList, QueuePanel } from '../components/DraftPlayers';
import ComingSoonPage from './ComingSoonPage';
import { authMessage, useAuth } from '../hooks/useAuth';
import { CLASSIC, usePool } from '../hooks/usePool';
import { useRankings } from '../hooks/useRankings';
import { memberNames, onTheClock, type DraftDoc } from '../domain/hostedState';
import { DRAFT_TYPES, draftSlots, shuffle } from '../domain/poolSetup';
import { autoPick, byRank, pickBlocker, WILD_CARDS, wildCardsFor, type DraftPrefs } from '../domain/draftRoom';
import { normName } from '../domain/format';
import { makePick, savePrefs, startDraft, type HostedPool } from '../lib/pools';

const when = (d: Date) =>
  d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const NO_PREFS: DraftPrefs = { queue: [], auto: false };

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

/** Your queue and auto-draft switch for this pool, saved as you change them. */
function useMyPrefs(poolId: string) {
  const { session } = useAuth();
  const { prefs } = usePool();
  const uid = session?.uid ?? '';
  const mine = prefs[uid] ?? NO_PREFS;
  const [err, setErr] = useState('');
  const save = (next: DraftPrefs) => {
    setErr('');
    savePrefs(poolId, uid, next).catch((e) => setErr(authMessage(e)));
  };
  const toggle = (g: string) => save({ ...mine, queue: mine.queue.includes(g) ? mine.queue.filter((x) => x !== g) : [...mine.queue, g] });
  return { uid, mine, save, toggle, err };
}

function DraftSetup({ p }: { p: HostedPool }) {
  const { session } = useAuth();
  const { eventDoc, profiles, scores } = usePool();
  const rankOf = useRankings();
  const my = useMyPrefs(p.id);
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
  const field = isHost ? parseField(fieldText) : eventDoc?.field ?? [];
  const wcKind = p.wildCard;
  const wcLabel = WILD_CARDS[wcKind].label;
  const suggested = useMemo(() => wildCardsFor(wcKind, field, scores.players, rankOf), [wcKind, field.join('|'), scores.players, rankOf]); // eslint-disable-line react-hooks/exhaustive-deps
  const [wcText, setWcText] = useState('');
  useEffect(() => {
    if (suggested.length) setWcText((t) => t || suggested.join('\n'));
  }, [suggested]);
  const inField = new Set(field.map(normName));
  const wildCards = wcKind === 'none' ? [] : parseField(wcText).filter((g) => inField.has(normName(g)));
  const need = shown.length * teamSize;
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const hostName = names[p.hostUid] ?? 'The host';
  const ranked = useMemo(() => byRank(field, rankOf), [field.join('|'), rankOf]); // eslint-disable-line react-hooks/exhaustive-deps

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
      const exact = new Map(field.map((g) => [normName(g), g]));
      await startDraft(p, p.draftOrder === 'random' ? shuffle(shown) : shown, field, wildCards.map((g) => exact.get(normName(g))!));
    } catch (e) {
      setErr(authMessage(e));
      setBusy(false);
    }
  }

  const wcProblem =
    wcKind === 'none'
      ? ''
      : wildCards.length < shown.length
        ? 'List at least ' + shown.length + ' wild cards from the field (one per team).'
        : field.length - wildCards.length < shown.length * (teamSize - 1)
          ? 'Too many wild cards: teams need ' + shown.length * (teamSize - 1) + ' other golfers in the field.'
          : '';
  const problem = shown.length < 2 ? 'You need at least 2 members to draft.' : field.length < need ? 'Add ' + (need - field.length) + ' more golfers to the field.' : wcProblem;

  return (
    <section className="max-w-6xl">
      <PageHeader
        eyebrow={p.eventName}
        title="Draft"
        sub={DRAFT_TYPES[p.draftType].label + ' draft · ' + teamSize + ' rounds · scheduled for ' + when(p.draftAt) + (wcKind !== 'none' ? ' · Wild card: ' + wcLabel : '')}
      />

      {!isHost && (
        <Alert severity="info" variant="outlined" sx={{ mb: 3 }}>
          Waiting for {hostName} to start the draft. It's scheduled for {when(p.draftAt)}; this page updates by itself. Build your queue below in the meantime.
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
                      <IconButton size="small" aria-label={'Move ' + names[u] + ' up'} disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUpwardRounded fontSize="small" />
                      </IconButton>
                      <IconButton size="small" aria-label={'Move ' + names[u] + ' down'} disabled={i === shown.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDownwardRounded fontSize="small" />
                      </IconButton>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {isHost && (
          <div className="card">
            <div className="card-hd">
              <h2>Field</h2>
              <span className={'text-sm ' + (field.length >= need ? 'text-gray-l' : 'text-red-l')}>{field.length} golfers · {need} needed</span>
            </div>
            <div className="flex flex-col gap-4 p-4">
              <TextField
                label="Golfers who can be drafted"
                multiline
                minRows={8}
                maxRows={14}
                value={fieldText}
                onChange={(e) => setFieldText(e.target.value)}
                placeholder={'Scottie Scheffler\nRory McIlroy\nXander Schauffele'}
                helperText={eventDoc?.field?.length ? 'Filled in from ESPN’s field. Edit it if you need to.' : 'ESPN usually posts the field the week before. Until then, one golfer per line.'}
              />
              {wcKind !== 'none' && (
                <TextField
                  label={'Wild cards (' + wcLabel + ')'}
                  multiline
                  minRows={4}
                  maxRows={10}
                  value={wcText}
                  onChange={(e) => setWcText(e.target.value)}
                  error={!!wcProblem}
                  helperText={
                    (wcProblem || wildCards.length + ' wild cards in the field. ') +
                    (wcKind === 'custom' ? ' Choose any golfers from the field, one per line.' : ' Suggested from ESPN and the world ranking; edit as you like.')
                  }
                />
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="card">
          <div className="card-hd"><h2>Players</h2><span className="text-sm text-gray-l">Best world ranking first</span></div>
          <PlayerList
            golfers={ranked}
            players={scores.players}
            rankOf={rankOf}
            wildCards={new Set(wcKind === 'none' ? [] : isHost ? wildCards : suggested)}
            wildCardLabel={wcLabel}
            queue={my.mine.queue}
            onQueue={my.toggle}
          />
        </div>
        <div className="card self-start">
          <div className="card-hd"><h2>Your queue</h2></div>
          <QueuePanel queue={my.mine.queue} taken={new Set()} auto={my.mine.auto} onChange={my.save} wildCards={new Set(wildCards)} />
          {my.err && <p className="px-4 pb-3 text-sm text-red-l">{my.err}</p>}
        </div>
      </div>

      {err && <Alert severity="error" variant="outlined" sx={{ mt: 3 }}>{err}</Alert>}

      {isHost && (
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {problem && <span className="mr-auto text-sm text-gray-l">{problem}</span>}
          <Button variant="contained" size="large" disabled={!!problem || busy} onClick={() => setConfirm(true)}>
            {busy ? 'Starting…' : 'Start the draft'}
          </Button>
        </div>
      )}

      <Dialog open={confirm} onClose={() => setConfirm(false)}>
        <DialogTitle>Start the draft now?</DialogTitle>
        <DialogContent>
          Joining closes and the {p.draftOrder === 'random' ? 'order is shuffled and' : 'order is'} locked. {shown.length} teams will each draft {teamSize} golfers
          {wcKind !== 'none' ? ', exactly one of them a wild card (' + wcLabel + ')' : ''}.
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
  const { profiles, prefs, scores } = usePool();
  const rankOf = useRankings();
  const my = useMyPrefs(p.id);
  const uid = my.uid;
  const names = useNames(d.order);
  const clock = onTheClock(d);
  const isHost = uid === p.hostUid;
  const myTurn = !!clock && clock.uid === uid;
  const canPick = !!clock && (myTurn || isHost);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const taken = useMemo(() => new Set(d.taken), [d.taken]);
  const wildCards = useMemo(() => new Set(d.wildCards ?? []), [d.wildCards]);
  const wcLabel = WILD_CARDS[p.wildCard].label;
  const best = useMemo(() => byRank(d.field, rankOf), [d.field, rankOf]);
  const available = best.filter((g) => !taken.has(g));
  const k = d.picks.length;

  // Auto draft: whoever has the room open makes the pick for a member on auto. The member's own
  // screen goes first; others wait a few seconds. The pick number guard drops duplicates.
  const autoFor = clock && prefs[clock.uid]?.auto ? clock.uid : null;
  const autoQueue = autoFor ? prefs[autoFor]?.queue ?? [] : [];
  useEffect(() => {
    if (!autoFor) return;
    const t = setTimeout(
      () => {
        const g = autoPick(d, autoFor, autoQueue, best);
        if (!g) return;
        makePick(p.id, g, k).catch((e) => {
          if (!['app/pick-moved', 'app/golfer-taken', 'app/draft-over'].includes(e?.code)) console.error('[draft] auto pick', e);
        });
      },
      autoFor === uid ? 800 : 3000 + Math.random() * 3000,
    );
    return () => clearTimeout(t);
  }, [autoFor, k, autoQueue.join('|'), best]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pick(g: string) {
    setBusy(g);
    setErr('');
    try {
      await makePick(p.id, g, k);
    } catch (e) {
      setErr(authMessage(e));
    }
    setBusy(null);
  }

  const slots = useMemo(() => draftSlots(d.order, d.teamSize, d.draftType), [d.order, d.teamSize, d.draftType]);
  const upcoming = slots.slice(k, k + 8);
  const myNext = slots.findIndex((s, i) => i >= k && s.team === uid);
  const myPicks = d.picks.filter((x) => x.uid === uid).map((x) => x.golfer);
  const myWc = myPicks.find((g) => wildCards.has(g));

  return (
    <section>
      <PageHeader
        eyebrow={p.eventName}
        title="Draft"
        sub={DRAFT_TYPES[d.draftType].label + ' draft · ' + d.teamSize + ' rounds · ' + d.order.length + ' teams' + (wildCards.size ? ' · Wild card: ' + wcLabel : '')}
      />

      {clock ? (
        <div className={'card mb-4 flex flex-wrap items-center gap-4 p-4 ' + (myTurn ? 'border-green ring-1 ring-green' : '')}>
          <Avatar name={names[clock.uid]} photo={profiles?.find((x) => x.uid === clock.uid)?.photoUrl} size={48} border="var(--gold)" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-3xl leading-tight text-cream">{myTurn ? 'You’re on the clock' : names[clock.uid] + ' is on the clock'}</p>
            <p className="text-gray-l">
              Pick {clock.pick} of {clock.total} · Round {clock.round}
              {autoFor && ' · Auto draft is picking'}
              {!myTurn && !autoFor && isHost && ' · As host you can pick for them'}
              {!myTurn && myNext >= 0 && ' · Your next pick in ' + (myNext - k) + (myNext - k === 1 ? ' pick' : ' picks')}
            </p>
          </div>
          {my.mine.auto && <Chip icon={<BoltRounded />} label="Auto draft on" color="secondary" variant="outlined" />}
        </div>
      ) : (
        <Alert severity="success" variant="outlined" sx={{ mb: 3 }} action={<Button component={RouterLink} to="/" color="inherit">See standings</Button>}>
          The draft is complete. Standings update as scores come in.
        </Alert>
      )}

      {clock && (
        <ol className="mb-5 flex gap-2 overflow-x-auto pb-1" aria-label="Upcoming picks">
          {upcoming.map((s, i) => (
            <li
              key={s.pick}
              className={'shrink-0 rounded-md border px-3 py-1.5 text-sm ' + (i === 0 ? 'border-green bg-green/15 text-cream' : s.team === uid ? 'border-gold-d text-gold' : 'border-line text-gray-l')}
            >
              <span className="mr-1.5 font-mono text-xs">{s.pick}</span>
              {s.team === uid ? 'You' : names[s.team]}
              {prefs[s.team]?.auto && <BoltRounded sx={{ fontSize: 14, ml: 0.5 }} />}
            </li>
          ))}
        </ol>
      )}

      {err && <Alert severity="error" variant="outlined" sx={{ mb: 3 }}>{err}</Alert>}
      {my.err && <Alert severity="error" variant="outlined" sx={{ mb: 3 }}>{my.err}</Alert>}

      {clock && (
        <div className="mb-5 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="card">
            <div className="card-hd"><h2>Available</h2><span className="text-sm text-gray-l">{available.length} left · best world ranking first</span></div>
            <PlayerList
              golfers={available}
              players={scores.players}
              rankOf={rankOf}
              wildCards={wildCards}
              wildCardLabel={wcLabel}
              queue={my.mine.queue}
              onQueue={my.toggle}
              blocker={(g) => (canPick ? pickBlocker(d, clock.uid, g) : 'Not your turn')}
              onDraft={pick}
              draftLabel={myTurn || !isHost ? 'Draft' : 'Draft for ' + names[clock.uid].split(' ')[0]}
              busy={busy}
            />
          </div>
          <div className="flex flex-col gap-5 self-start">
            <div className="card">
              <div className="card-hd"><h2>Your queue</h2></div>
              <QueuePanel queue={my.mine.queue} taken={taken} auto={my.mine.auto} onChange={my.save} wildCards={wildCards} />
            </div>
            {wildCards.size > 0 && (
              <div className="card p-4 text-sm">
                <p className="font-medium text-cream">Wild card: {wcLabel}</p>
                <p className="mt-1 text-gray-l">
                  {myWc
                    ? 'Done: ' + myWc + '.'
                    : 'You still need one. ' + (d.teamSize - myPicks.length <= 1 ? 'Your last pick must be a wild card.' : 'You can take it any round; your last pick is saved for it.')}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <div className={'grid gap-3 sm:grid-cols-2 ' + (clock ? 'lg:grid-cols-3 xl:grid-cols-4' : 'xl:grid-cols-3')}>
        {d.order.map((u) => {
          const picks = d.picks.filter((x) => x.uid === u);
          const pr = profiles?.find((x) => x.uid === u);
          return (
            <div key={u} className={'card ' + (clock?.uid === u ? 'border-green' : '')}>
              <div className="flex items-center gap-2.5 border-b border-line bg-bg3 px-3 py-2">
                <Avatar name={names[u]} photo={pr?.photoUrl} size={28} border="var(--border)" />
                <span className="min-w-0 flex-1 truncate font-semibold">{names[u]}</span>
                {prefs[u]?.auto && <BoltRounded fontSize="small" titleAccess="Auto draft on" className="text-gray-l" />}
                {u === uid && <Chip size="small" label="You" variant="outlined" color="secondary" />}
              </div>
              <ol className="px-3 py-2 text-sm">
                {Array.from({ length: d.teamSize }, (_, i) => (
                  <li key={i} className="flex gap-2 py-0.5">
                    <span className="w-4 text-right font-mono text-gray">{i + 1}</span>
                    <span className={picks[i] ? 'text-cream' : 'text-gray'}>{picks[i]?.golfer ?? '—'}</span>
                    {picks[i] && wildCards.has(picks[i].golfer) && <span className="text-xs text-gold">WC</span>}
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </section>
  );
}
