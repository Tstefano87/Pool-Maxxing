import { EventLogo } from '../components/EventLogo';
import { useTournaments } from '../hooks/useTournaments';
import { finalRecord } from '../lib/history';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Tooltip,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import PublicRounded from '@mui/icons-material/PublicRounded';
import { PageHeader } from '../components/AppShell';
import { authMessage, useAuth } from '../hooks/useAuth';
import { usePool } from '../hooks/usePool';
import { DRAFT_TYPES, joinWindow, MAX_HOSTED_POOLS, SCORING_CHOICES } from '../domain/poolSetup';
import { fullName } from '../domain/profile';
import {
  closePool,
  deletePool,
  hostedActiveCount,
  joinPublicPool,
  joinWithCode,
  leavePool,
  listMyPools,
  listOpenPublicPools,
  type HostedPool,
} from '../lib/pools';

const when = (d: Date) =>
  d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const scoringLabel = (p: HostedPool) =>
  Object.values(SCORING_CHOICES).find((c) => c.mode === p.scoring.mode)?.label ?? p.scoring.mode;

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-line bg-bg3 py-0.5 pl-2.5 pr-0.5">
      <span className="font-mono font-semibold tracking-[0.15em] text-cream">{code}</span>
      <Tooltip title={copied ? 'Copied' : 'Copy code'}>
        <IconButton
          size="small"
          aria-label="Copy access code"
          onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true))}
        >
          <ContentCopyRounded fontSize="inherit" />
        </IconButton>
      </Tooltip>
    </span>
  );
}

type Confirm = { pool: HostedPool; action: 'delete' | 'leave' | 'close' } | null;

const buyInText = (p: HostedPool) =>
  p.buyIn ? ' · ' + p.buyIn.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: p.buyIn % 1 ? 2 : 0 }) + ' buy-in' : '';

export default function PoolsPage() {
  const { fbUser } = useAuth();
  const { profiles, wantProfiles, select, currentId } = usePool();
  const tournaments = useTournaments();
  const navigate = useNavigate();
  const openPool = (id: string, to = '/') => {
    select(id);
    navigate(to);
  };
  const uid = fbUser!.uid;
  const created = (useLocation().state ?? null) as { created?: string; code?: string | null; name?: string } | null;

  const [mine, setMine] = useState<HostedPool[] | null>(null);
  const [open, setOpen] = useState<HostedPool[] | null>(null);
  const [hosting, setHosting] = useState(0);
  const [loadErr, setLoadErr] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const load = useCallback(async () => {
    try {
      const [m, o, h] = await Promise.all([listMyPools(uid), listOpenPublicPools(), hostedActiveCount(uid)]);
      setMine(m);
      setOpen(o.filter((p) => !p.memberUids.includes(uid)));
      setHosting(h);
      setLoadErr('');
    } catch (e) {
      setLoadErr(authMessage(e));
      setMine((m) => m ?? []);
      setOpen((o) => o ?? []);
    }
  }, [uid]);
  useEffect(() => void load(), [load]);
  useEffect(() => wantProfiles((open ?? []).map((p) => p.hostUid)), [open, wantProfiles]);

  const hostName = (p: HostedPool) => {
    if (p.hostUid === uid) return 'You';
    const pr = profiles?.find((x) => x.uid === p.hostUid);
    return pr ? fullName(pr) || '@' + pr.username : 'Another player';
  };

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: authMessage(e) });
    }
    setBusy(null);
  }

  function submitCode(e: FormEvent) {
    e.preventDefault();
    run('code', () => joinWithCode(code, uid).then((id) => { setCode(''); select(id); }), "You're in. It's now your selected pool.");
  }

  function doConfirm() {
    if (!confirm) return;
    const { pool: p, action } = confirm;
    setConfirm(null);
    if (action === 'delete') run(p.id, () => deletePool(p, uid), `Deleted ${p.name}.`);
    if (action === 'leave') run(p.id, () => leavePool(p.id, uid), `You left ${p.name}.`);
    if (action === 'close')
      run(
        p.id,
        async () => closePool(p, uid, await finalRecord(p, tournaments?.find((t) => t.id === p.eventId)?.espnId, profiles)),
        `Closed ${p.name}. Its final standings are saved to History.`,
      );
  }

  const atLimit = hosting >= MAX_HOSTED_POOLS;

  return (
    <section className="max-w-4xl">
      <PageHeader
        title="Pools"
        sub={`Host up to ${MAX_HOSTED_POOLS} pools at once, and join as many as you like.`}
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Button component={RouterLink} to="/pools/new" variant="contained" startIcon={<AddRounded />} disabled={atLimit}>
          Create a pool
        </Button>
        <span className="text-sm text-gray-l">
          {atLimit ? `You're hosting ${MAX_HOSTED_POOLS} of ${MAX_HOSTED_POOLS}. Delete or close one to host another.` : `You're hosting ${hosting} of ${MAX_HOSTED_POOLS}.`}
        </span>
      </div>

      {created?.created && (
        <Alert severity="success" variant="outlined" sx={{ mb: 3 }}>
          Created {created.name}.{' '}
          {created.code ? (
            <>Share this access code so people can join: <CopyCode code={created.code} /></>
          ) : (
            'It’s listed under Open public pools for anyone to join.'
          )}
        </Alert>
      )}
      {msg && <Alert severity={msg.ok ? 'success' : 'error'} variant="outlined" sx={{ mb: 3 }}>{msg.text}</Alert>}
      {loadErr && <Alert severity="error" variant="outlined" sx={{ mb: 3 }}>{loadErr}</Alert>}

      <div className="card mb-5">
        <div className="card-hd"><h2>Your pools</h2></div>
        {mine === null ? (
          <div className="flex justify-center p-6"><CircularProgress size={24} /></div>
        ) : mine.length === 0 ? (
          <p className="p-4 text-gray-l">You aren't in any pools yet. Create one, join a public pool, or enter a code below.</p>
        ) : (
          <ul className="divide-y divide-line">
            {mine.map((p) => {
              const isHost = p.hostUid === uid;
              const ended = new Date() > p.eventEndsAt;
              return (
                <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 gap-4">
                  <EventLogo eventId={p.eventId} size={48} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-2xl leading-tight text-cream">{p.name}</h3>
                      {isHost && <Chip size="small" label="Host" color="secondary" variant="outlined" />}
                      {p.status === 'done' && <Chip size="small" label="Finished" variant="outlined" />}
                    </div>
                    <p className="text-gray-l">
                      {p.eventName} · Draft {when(p.draftAt)}{buyInText(p)}
                    </p>
                    <p className="mt-1 text-sm text-gray-l">
                      {scoringLabel(p)} · {DRAFT_TYPES[p.draftType]?.label ?? p.draftType} draft ·{' '}
                      {p.memberUids.length} {p.memberUids.length === 1 ? 'member' : 'members'} · Host: {hostName(p)}
                    </p>
                    {p.accessCode && (
                      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-l">
                        <LockRounded fontSize="inherit" /> Access code <CopyCode code={p.accessCode} />
                      </p>
                    )}
                  </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {p.id === currentId ? (
                      <Chip size="small" label="Selected" color="primary" sx={{ alignSelf: 'center' }} />
                    ) : (
                      <Button size="small" variant="outlined" onClick={() => openPool(p.id)}>Open</Button>
                    )}
                    {isHost && p.status === 'open' && (
                      <Button size="small" onClick={() => openPool(p.id, '/draft')}>Draft room</Button>
                    )}
                    {isHost && p.status === 'open' && (
                      <Button color="error" size="small" disabled={busy === p.id} onClick={() => setConfirm({ pool: p, action: 'delete' })}>
                        Delete
                      </Button>
                    )}
                    {isHost && p.status !== 'done' && ended && (
                      <Button size="small" variant="outlined" disabled={busy === p.id} onClick={() => setConfirm({ pool: p, action: 'close' })}>
                        Close pool
                      </Button>
                    )}
                    {!isHost && p.status === 'open' && (
                      <Button color="inherit" size="small" disabled={busy === p.id} onClick={() => setConfirm({ pool: p, action: 'leave' })}>
                        Leave
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="card mb-5">
        <div className="card-hd"><h2>Join a private pool</h2></div>
        <form onSubmit={submitCode} noValidate className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
          <TextField
            label="Access code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="8 letters and numbers"
            slotProps={{ htmlInput: { maxLength: 12, autoCapitalize: 'characters', spellCheck: false, className: 'font-mono tracking-[0.15em]' } }}
            sx={{ maxWidth: { sm: 280 } }}
          />
          <Button type="submit" variant="contained" disabled={busy === 'code' || code.trim().length < 8} sx={{ mt: { sm: 1 } }}>
            {busy === 'code' ? 'Joining…' : 'Join pool'}
          </Button>
        </form>
      </div>

      <div className="card">
        <div className="card-hd"><h2>Open public pools</h2></div>
        {open === null ? (
          <div className="flex justify-center p-6"><CircularProgress size={24} /></div>
        ) : open.length === 0 ? (
          <p className="p-4 text-gray-l">No public pools are taking members right now.</p>
        ) : (
          <ul className="divide-y divide-line">
            {open.map((p) => {
              const w = joinWindow(p);
              return (
                <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 gap-4">
                  <EventLogo eventId={p.eventId} size={48} />
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-2 font-display text-2xl leading-tight text-cream">
                      <PublicRounded fontSize="small" className="text-gray-l" /> {p.name}
                    </h3>
                    <p className="text-gray-l">{p.eventName} · Draft {when(p.draftAt)}{buyInText(p)}</p>
                    <p className="mt-1 text-sm text-gray-l">
                      {scoringLabel(p)} · {p.memberUids.length} {p.memberUids.length === 1 ? 'member' : 'members'} · Host: {hostName(p)}
                      {w.closes && ` · Joining closes ${when(w.closes)}`}
                    </p>
                  </div>
                  </div>
                  <Button
                    variant="outlined"
                    disabled={!w.open || busy === p.id}
                    onClick={() => run(p.id, () => joinPublicPool(p.id, uid).then(() => select(p.id)), `You joined ${p.name}. It's now your selected pool.`)}
                  >
                    {busy === p.id ? 'Joining…' : 'Join'}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={!!confirm} onClose={() => setConfirm(null)}>
        <DialogTitle>
          {confirm?.action === 'delete' ? `Delete ${confirm.pool.name}?` : confirm?.action === 'leave' ? `Leave ${confirm?.pool.name}?` : `Close ${confirm?.pool.name}?`}
        </DialogTitle>
        <DialogContent>
          {confirm?.action === 'delete' && 'The pool and its members list are removed for everyone. This can’t be undone.'}
          {confirm?.action === 'leave' && 'You can join again before joining closes.'}
          {confirm?.action === 'close' && 'The tournament is over. Closing saves the final standings to everyone’s History, marks the pool finished and frees one of your hosting slots.'}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant="contained" color={confirm?.action === 'delete' ? 'error' : 'primary'} onClick={doConfirm}>
            {confirm?.action === 'delete' ? 'Delete pool' : confirm?.action === 'leave' ? 'Leave pool' : 'Close pool'}
          </Button>
        </DialogActions>
      </Dialog>
    </section>
  );
}
