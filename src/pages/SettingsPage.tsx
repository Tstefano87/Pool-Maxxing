import { useState } from 'react';
import { PageHeader } from '../components/AppShell';
import { authMessage, useAuth } from '../hooks/useAuth';
import { usePool } from '../hooks/usePool';
import { useTheme } from '../hooks/useTheme';

export default function SettingsPage() {
  const { pool } = usePool();
  const { theme, pinned, toggle, reset } = useTheme();
  const S = pool.S;
  const ti = S.tournInfo;

  return (
    <section className="max-w-xl">
      <PageHeader title="My Settings" sub="Preferences, appearance & league info" />

      <div className="card mb-4">
        <div className="card-hd"><h2>Appearance</h2></div>
        <div className="flex items-center justify-between gap-3 p-4">
          <div>
            <div className="font-semibold">{theme === 'dark' ? '🌙 Dark mode' : '☀️ Light mode'}</div>
            <div className="text-xs text-gray-l">{pinned ? 'Set on this device' : 'Following your system setting'}</div>
          </div>
          <div className="flex gap-2">
            {pinned && <button className="btn-ghost" onClick={reset}>Use system</button>}
            <button className="btn-ghost" onClick={toggle}>Switch to {theme === 'dark' ? 'light' : 'dark'}</button>
          </div>
        </div>
      </div>

      <Account />

      <div className="card">
        <div className="card-hd"><h2>League Info</h2></div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 p-4 text-sm">
          <dt className="text-gray-l">Pool</dt><dd>{ti.pool || '—'}</dd>
          <dt className="text-gray-l">Tournament</dt><dd>{[ti.year, ti.tournament].filter(Boolean).join(' ') || '—'}</dd>
          <dt className="text-gray-l">Course</dt><dd>{ti.course || '—'} {ti.par ? `(par ${ti.par})` : ''}</dd>
          <dt className="text-gray-l">Scoring</dt>
          <dd>
            {S.scoring.mode === 'earnings' ? 'Earnings' : 'Stroke play'} · {S.scoring.teamSize || 6} picks ·{' '}
            {S.scoring.scoresCount === 'all' ? 'all count' : `best ${S.scoring.scoresCount} count`}
            {S.scoring.cutPenalty !== false ? ' · missed cut takes worst R3/R4' : ''}
          </dd>
          {S.payouts.showColumn !== false && (
            <>
              <dt className="text-gray-l">Payouts</dt>
              <dd>1st ${S.payouts.p1} · 2nd ${S.payouts.p2} · 3rd ${S.payouts.p3}</dd>
            </>
          )}
        </dl>
      </div>
    </section>
  );
}

function Account() {
  const { fbUser, session, sendReset, logout } = useAuth();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const providers = (fbUser?.providerData || []).map((p) => p.providerId);
  const hasPassword = providers.includes('password');

  async function reset() {
    if (!fbUser?.email) return;
    setBusy(true);
    try {
      await sendReset(fbUser.email);
      setMsg({ ok: true, text: `Password reset link sent to ${fbUser.email}.` });
    } catch (e) {
      setMsg({ ok: false, text: authMessage(e) });
    }
    setBusy(false);
  }

  return (
    <div className="card mb-4">
      <div className="card-hd"><h2>Account</h2></div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 p-4 pb-2 text-sm">
        <dt className="text-gray-l">Email</dt><dd className="truncate">{fbUser?.email}</dd>
        <dt className="text-gray-l">Team</dt><dd>{session?.user}{session?.isAdmin ? ' ★ admin' : ''}</dd>
        <dt className="text-gray-l">Sign-in</dt>
        <dd>{[providers.includes('google.com') && 'Google', hasPassword && 'Email & password'].filter(Boolean).join(' · ') || '—'}</dd>
      </dl>
      <div className="flex flex-wrap items-center gap-2 p-4 pt-2">
        {hasPassword && (
          <button className="btn-ghost" onClick={reset} disabled={busy}>Email me a password reset link</button>
        )}
        <button className="btn-ghost" onClick={logout}>Sign out</button>
        {msg && <span className={'text-sm ' + (msg.ok ? 'text-green-l' : 'text-red-l')}>{msg.text}</span>}
      </div>
    </div>
  );
}
