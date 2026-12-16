import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Button, Chip } from '@mui/material';
import EditRounded from '@mui/icons-material/EditRounded';
import LockResetRounded from '@mui/icons-material/LockResetRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import { PageHeader } from '../components/AppShell';
import { Avatar } from '../components/Avatar';
import { authMessage, useAuth } from '../hooks/useAuth';
import { usePool } from '../hooks/usePool';
import { fullName } from '../domain/profile';
import { fmtScore, money } from '../domain/format';

const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');

export default function ProfilePage() {
  const { session, fbUser, sendReset, logout } = useAuth();
  const { pool } = usePool();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!session) return null;

  const p = session.profile;
  const name = fullName(p) || p.username;
  const providers = (fbUser?.providerData || []).map((x) => x.providerId);
  const hasPassword = providers.includes('password');
  const ranked = pool.rankedTeams();
  const i = ranked.findIndex((r) => r.name === session.user);
  const me = ranked[i];
  const standing = me?.hasPicks
    ? `${ordinal(i + 1)} of ${ranked.length}, ${pool.isEarnings() ? money(me.val as number) : fmtScore(me.val)}`
    : 'Waiting for the draft';

  async function reset() {
    setBusy(true);
    try {
      await sendReset(session!.email);
      setMsg({ ok: true, text: `Password reset link sent to ${session!.email}.` });
    } catch (e) {
      setMsg({ ok: false, text: authMessage(e) });
    }
    setBusy(false);
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Profile" />

      <section className="card relative p-6 sm:p-8">
        <div className="relative flex flex-wrap items-center gap-5">
          <Avatar name={name} photo={p.photoUrl} size={88} border="var(--gold)" />
          <div className="min-w-0">
            <h2 className="font-display text-4xl leading-none tracking-wide text-cream">{name}</h2>
            <p className="mt-1 text-lg text-gray-l">@{p.username}</p>
            {session.isAdmin && <Chip label="Pool admin" size="small" color="secondary" variant="outlined" sx={{ mt: 1 }} />}
          </div>
        </div>

        <dl className="relative mt-6 grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
          <div>
            <dt className="text-gray-l">Email</dt>
            <dd className="truncate font-semibold">{p.email}</dd>
          </div>
          <div>
            <dt className="text-gray-l">Team</dt>
            <dd className="font-semibold">{session.user}</dd>
          </div>
          <div>
            <dt className="text-gray-l">This tournament</dt>
            <dd className="font-semibold">{standing}</dd>
          </div>
          <div>
            <dt className="text-gray-l">Signs in with</dt>
            <dd className="font-semibold">
              {[providers.includes('google.com') && 'Google', hasPassword && 'Email and password'].filter(Boolean).join(' and ') || '—'}
            </dd>
          </div>
        </dl>
      </section>

      {msg && <Alert severity={msg.ok ? 'success' : 'error'} variant="outlined" sx={{ mt: 3 }}>{msg.text}</Alert>}

      <div className="mt-8 flex flex-wrap gap-3 border-t border-line pt-6">
        <Button component={RouterLink} to="/profile/edit" variant="contained" startIcon={<EditRounded />}>
          Edit profile
        </Button>
        {hasPassword && (
          <Button variant="outlined" color="secondary" startIcon={<LockResetRounded />} onClick={reset} disabled={busy}>
            Email me a password reset link
          </Button>
        )}
        <Button color="inherit" startIcon={<LogoutRounded />} onClick={logout}>
          Sign out
        </Button>
      </div>
    </div>
  );
}
