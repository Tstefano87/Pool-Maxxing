import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import {
  Alert,
  Button,
  Checkbox,
  FormControlLabel,
  FormGroup,
  InputAdornment,
  MenuItem,
  Switch,
  TextField,
} from '@mui/material';
import { PageHeader } from '../components/AppShell';
import { ChoiceCards } from '../components/ChoiceCards';
import { EventLogo } from '../components/EventLogo';
import { authMessage, useAuth } from '../hooks/useAuth';
import { usePool } from '../hooks/usePool';
import { KIND_LABEL, upcomingEvents } from '../domain/tournaments';
import { useTournaments } from '../hooks/useTournaments';
import { WILD_CARDS, type WildCard } from '../domain/draftRoom';
import {
  defaultSetup,
  DRAFT_TYPES,
  MAX_HOSTED_POOLS,
  SCORING_CHOICES,
  validatePoolSetup,
  type DraftOrderMethod,
  type DraftType,
  type PoolSetup,
  type ScoringChoice,
  type SetupErrors,
  type Visibility,
} from '../domain/poolSetup';
import { createPool, hostedActiveCount } from '../lib/pools';
import type { Tiebreak } from '../domain/types';

const eventDate = (iso: string) =>
  new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** The evening before round 1, as a value for a datetime-local input. */
const eveBefore = (start: string) => {
  const d = new Date(start + 'T20:00:00');
  d.setDate(d.getDate() - 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T20:00`;
};

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="card mb-5">
      <div className="card-hd"><h2>{title}</h2>{sub && <span className="text-sm text-gray-l">{sub}</span>}</div>
      <div className="flex flex-col gap-5 p-4 sm:p-5">{children}</div>
    </section>
  );
}

export default function CreatePoolPage() {
  const { fbUser } = useAuth();
  const navigate = useNavigate();
  const { select } = usePool();
  const all = useTournaments();
  const events = useMemo(() => upcomingEvents(all ?? []), [all]);
  const eventById = (id: string) => all?.find((e) => e.id === id) ?? null;
  const [f, setF] = useState<PoolSetup>(() => defaultSetup());
  const [errs, setErrs] = useState<SetupErrors>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [hosting, setHosting] = useState<number | null>(null);
  const atLimit = hosting != null && hosting >= MAX_HOSTED_POOLS;

  useEffect(() => {
    if (fbUser) hostedActiveCount(fbUser.uid).then(setHosting).catch(() => setHosting(null));
  }, [fbUser]);

  const set = <K extends keyof PoolSetup>(k: K, v: PoolSetup[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrs((e) => ({ ...e, [k]: undefined }));
  };
  const event = eventById(f.eventId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = validatePoolSetup(f, event);
    setErrs(v);
    if (Object.keys(v).length) return setErr('Check the highlighted fields.');
    setBusy(true);
    setErr('');
    try {
      const pool = await createPool(f, event!, fbUser!.uid);
      select(pool.id);
      navigate('/pools', { state: { created: pool.id, code: pool.accessCode, name: pool.name } });
    } catch (e) {
      setErr(authMessage(e));
      setBusy(false);
    }
  }

  const countOptions = Array.from({ length: f.teamSize }, (_, i) => i + 1);
  const toggleTb = (t: Tiebreak) =>
    set('tiebreakers', f.tiebreakers.includes(t) ? f.tiebreakers.filter((x) => x !== t) : [...f.tiebreakers, t]);

  return (
    <form onSubmit={submit} noValidate className="max-w-3xl pb-10">
      <PageHeader title="Create a pool" sub="Pick a tournament, set the draft and choose how teams are scored." />

      {atLimit && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 3 }}>
          You're hosting {MAX_HOSTED_POOLS} pools, the most at once. Delete one that hasn't drafted, or close one whose
          tournament is over, to host another.
        </Alert>
      )}

      <Section title="Pool">
        <TextField
          label="Pool name"
          value={f.name}
          onChange={(e) => set('name', e.target.value)}
          required
          error={!!errs.name}
          helperText={errs.name}
          slotProps={{ htmlInput: { maxLength: 60 } }}
        />
        <TextField
          select
          label="Tournament"
          value={f.eventId}
          onChange={(e) => {
            const id = e.target.value;
            const ev = eventById(id);
            setF((s) => ({ ...s, eventId: id, draftLocal: s.draftLocal || (ev ? eveBefore(ev.start) : '') }));
            setErrs((x) => ({ ...x, eventId: undefined }));
          }}
          required
          error={!!errs.eventId}
          helperText={errs.eventId || event?.note || '2027 PGA Tour schedule. Only events that haven’t started are listed.'}
          slotProps={{
            select: {
              renderValue: (id) => {
                const ev = eventById(id as string);
                return ev ? (
                  <span className="flex items-center gap-3">
                    <EventLogo eventId={ev.id} size={28} />
                    <span className="truncate">{ev.name}</span>
                  </span>
                ) : null;
              },
            },
          }}
        >
          {events.map((ev) => (
            <MenuItem key={ev.id} value={ev.id} sx={{ gap: 1.5, py: 1 }}>
              <EventLogo eventId={ev.id} size={36} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{ev.name}</span>
                <span className="text-sm text-gray-l">
                  {[eventDate(ev.start), KIND_LABEL[ev.kind]].filter(Boolean).join(' · ')}
                </span>
              </span>
            </MenuItem>
          ))}
        </TextField>
        <div>
          <p className="mb-2 font-semibold">Who can join</p>
          <ChoiceCards<Visibility>
            label="Who can join"
            value={f.visibility}
            onChange={(v) => set('visibility', v)}
            options={[
              { value: 'private', title: 'Private', body: "People join with an access code you share. You'll get the code once the pool is created." },
              { value: 'public', title: 'Public', body: 'Listed for everyone. Anyone can join until an hour before the draft.' },
            ]}
          />
        </div>
        <TextField
          label="Buy-in (optional)"
          type="number"
          value={f.buyIn ?? ''}
          onChange={(e) => set('buyIn', e.target.value === '' ? null : Number(e.target.value))}
          error={!!errs.buyIn}
          helperText={errs.buyIn || 'Per member. Shown on the pool so everyone knows the stakes. Collect it outside the app.'}
          slotProps={{ input: { startAdornment: <InputAdornment position="start">$</InputAdornment> }, htmlInput: { min: 1, max: 10000, step: 5 } }}
          sx={{ maxWidth: { sm: 240 } }}
        />
      </Section>

      <Section title="Draft">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Draft starts"
            type="datetime-local"
            value={f.draftLocal}
            onChange={(e) => set('draftLocal', e.target.value)}
            required
            error={!!errs.draftLocal}
            helperText={errs.draftLocal || 'Your local time. It must finish before round 1 tees off.'}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            select
            label="Golfers per team"
            value={f.teamSize}
            onChange={(e) => {
              const n = Number(e.target.value);
              setF((s) => ({
                ...s,
                teamSize: n,
                scoresCount: s.scoresCount !== 'all' && s.scoresCount > n ? n : s.scoresCount,
                dailyCount: Math.min(s.dailyCount, n),
              }));
            }}
            error={!!errs.teamSize}
            helperText={errs.teamSize || 'How many rounds the draft runs.'}
          >
            {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
          </TextField>
        </div>
        <div>
          <p className="mb-2 font-semibold">Draft type</p>
          <ChoiceCards<DraftType>
            label="Draft type"
            columns={3}
            value={f.draftType}
            onChange={(v) => set('draftType', v)}
            options={(Object.keys(DRAFT_TYPES) as DraftType[]).map((k) => ({ value: k, title: DRAFT_TYPES[k].label, body: DRAFT_TYPES[k].how }))}
          />
        </div>
        <div>
          <p className="mb-2 font-semibold">Draft order</p>
          <ChoiceCards<DraftOrderMethod>
            label="Draft order"
            value={f.draftOrder}
            onChange={(v) => set('draftOrder', v)}
            options={[
              { value: 'random', title: 'Random', body: 'Shuffled when the draft starts.' },
              { value: 'host', title: 'Set by you', body: 'You arrange the order once everyone has joined.' },
            ]}
          />
        </div>
        <TextField
          select
          label="Wild card"
          value={f.wildCard}
          onChange={(e) => set('wildCard', e.target.value as WildCard)}
          helperText={WILD_CARDS[f.wildCard].how}
        >
          {(Object.keys(WILD_CARDS) as WildCard[]).map((k) => <MenuItem key={k} value={k}>{WILD_CARDS[k].label}</MenuItem>)}
        </TextField>
      </Section>

      <Section title="Scoring">
        <ChoiceCards<ScoringChoice>
          label="Scoring"
          value={f.scoring}
          onChange={(v) => set('scoring', v)}
          options={(Object.keys(SCORING_CHOICES) as ScoringChoice[]).map((k) => {
            const c = SCORING_CHOICES[k];
            return {
              value: k,
              title: c.label,
              body: (
                <>
                  {c.how} <strong className="font-semibold text-cream">{c.winner}.</strong>
                  <span className="mt-1 block">{c.bestFor}</span>
                </>
              ),
            };
          })}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          {f.scoring === 'dailyBest' ? (
            <TextField
              select
              label="Scores that count each round"
              value={f.dailyCount}
              onChange={(e) => set('dailyCount', Number(e.target.value))}
              error={!!errs.dailyCount}
              helperText={errs.dailyCount || `The best ${f.dailyCount} of ${f.teamSize} each day.`}
            >
              {countOptions.map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
            </TextField>
          ) : (
            <TextField
              select
              label="Golfers that count"
              value={f.scoresCount}
              onChange={(e) => set('scoresCount', e.target.value === 'all' ? 'all' : Number(e.target.value))}
              error={!!errs.scoresCount}
              helperText={errs.scoresCount || 'For the whole event.'}
            >
              <MenuItem value="all">All {f.teamSize}</MenuItem>
              {countOptions.slice(0, -1).map((n) => <MenuItem key={n} value={n}>Best {n}</MenuItem>)}
            </TextField>
          )}

          {f.scoring === 'earnings' && (
            <TextField
              label="Event purse (optional)"
              type="number"
              value={f.purse ?? ''}
              onChange={(e) => set('purse', e.target.value === '' ? null : Number(e.target.value))}
              error={!!errs.purse}
              helperText={errs.purse || 'Lets money update live during the event. Without it, totals appear when official earnings post.'}
              slotProps={{ input: { startAdornment: <InputAdornment position="start">$</InputAdornment> }, htmlInput: { min: 0, step: 100000 } }}
            />
          )}
          {f.scoring === 'points' && (
            <TextField
              label="Bonus for making the cut"
              type="number"
              value={f.madeCutPoints}
              onChange={(e) => set('madeCutPoints', Number(e.target.value))}
              error={!!errs.madeCutPoints}
              helperText={errs.madeCutPoints || 'Points per golfer who survives the cut. 0 for none.'}
              slotProps={{ input: { endAdornment: <InputAdornment position="end">pts</InputAdornment> }, htmlInput: { min: 0, max: 100 } }}
            />
          )}
        </div>

        {(f.scoring === 'toPar' || f.scoring === 'dailyBest') && (
          <FormControlLabel
            control={<Switch checked={f.cutPenalty} onChange={(e) => set('cutPenalty', e.target.checked)} />}
            label="A missed cut takes the field's worst weekend rounds"
          />
        )}
      </Section>

      <Section title="Tie-breakers" sub="Tried in this order. Teams still tied share the place and split its payout.">
        <FormGroup>
          <FormControlLabel
            control={<Checkbox checked={f.tiebreakers.includes('playoff')} onChange={() => toggleTb('playoff')} />}
            label="Scorecard playoff: best golfer against best golfer, then second against second"
          />
        </FormGroup>
      </Section>

      {err && <Alert severity="error" variant="outlined" sx={{ mb: 3 }}>{err}</Alert>}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {hosting != null && !atLimit && (
          <span className="mr-auto text-sm text-gray-l">You're hosting {hosting} of {MAX_HOSTED_POOLS} pools.</span>
        )}
        <Button component={RouterLink} to="/pools" color="inherit">Cancel</Button>
        <Button type="submit" variant="contained" size="large" disabled={busy || atLimit}>
          {busy ? 'Creating…' : 'Create pool'}
        </Button>
      </div>
    </form>
  );
}
