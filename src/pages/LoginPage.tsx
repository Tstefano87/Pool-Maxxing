import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router';
import { authMessage, useAuth } from '../hooks/useAuth';
import { AuthCard, Divider, FormError, FormNotice, GoogleButton } from '../components/AuthCard';
import { isAuthHost } from '../lib/hosts';
import { Loading } from '../components/guards';

type Mode = 'signin' | 'signup' | 'forgot';

export default function LoginPage() {
  const { status } = useAuth();
  if (status === 'loading') return <Loading />;
  if (status === 'ready') return <Navigate to="/my-team" replace />;
  if (status === 'unverified') return <VerifyEmail />;
  if (status === 'noTeam') return <NoTeam />;
  if (status === 'error') return <DataError />;
  return <SignedOut />;
}

function SignedOut() {
  const { signIn, signUp, signInWithGoogle, sendReset } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');

  const go = (m: Mode) => {
    setMode(m);
    setErr('');
    setNotice('');
    setPassword('');
    setConfirm('');
  };

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setErr('');
    setNotice('');
    try {
      await fn();
    } catch (e) {
      setErr(authMessage(e));
    }
    setBusy(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === 'forgot') {
      return run(async () => {
        await sendReset(email);
        setNotice(`If an account exists for ${email.trim()}, a password reset link is on its way. Check your inbox (and spam).`);
      });
    }
    if (mode === 'signup') {
      if (password.length < 8) return setErr('Use at least 8 characters for your password.');
      if (password !== confirm) return setErr("Passwords don't match.");
      return run(() => signUp(email, password));
    }
    return run(() => signIn(email, password, remember));
  }

  const title = mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create your account' : 'Reset your password';

  return (
    <AuthCard
      footer={
        mode === 'signin' ? (
          <>New to the pool? <button className="cursor-pointer text-gold hover:underline" onClick={() => go('signup')}>Create an account</button></>
        ) : (
          <button className="cursor-pointer text-gold hover:underline" onClick={() => go('signin')}>← Back to sign in</button>
        )
      }
    >
      <h2 className="mb-4 text-center font-display text-2xl tracking-wider text-cream">{title}</h2>

      {mode !== 'forgot' && !isAuthHost() && (
        <p className="mb-4 rounded-lg border border-line px-3 py-2 text-center text-xs text-gray-l">
          Preview link: Google sign-in only works on the live site. Use your email and password here.
        </p>
      )}
      {mode !== 'forgot' && isAuthHost() && (
        <>
          <GoogleButton
            disabled={busy}
            label={mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}
            onClick={() => run(signInWithGoogle)}
          />
          <Divider label="or with email" />
        </>
      )}
      {mode === 'forgot' && (
        <p className="mb-4 text-center text-sm text-gray-l">Enter your account email and we'll send you a link to choose a new password.</p>
      )}

      <form onSubmit={submit} noValidate>
        <label className="label" htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          className="field mb-3"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          inputMode="email"
          required
          autoFocus
        />
        {mode !== 'forgot' && (
          <>
            <div className="flex items-baseline justify-between">
              <label className="label" htmlFor="password">Password</label>
              {mode === 'signin' && (
                <button type="button" className="cursor-pointer text-xs text-gray-l hover:text-gold" onClick={() => go('forgot')}>
                  Forgot password?
                </button>
              )}
            </div>
            <input
              id="password"
              type="password"
              className="field mb-3"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              required
            />
          </>
        )}
        {mode === 'signup' && (
          <>
            <label className="label" htmlFor="confirm">Confirm password</label>
            <input
              id="confirm"
              type="password"
              className="field mb-2"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              required
            />
            <p className="mb-3 text-xs text-gray-l">Use the email the admin has on file for you — that's how your account finds your team. We'll email you a link to verify it.</p>
          </>
        )}
        {mode === 'signin' && (
          <label className="mb-4 flex items-center gap-2 text-sm text-gray-l">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-green-l" />
            Keep me signed in on this device
          </label>
        )}
        <button className="btn w-full" disabled={busy || !email.trim()}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
        </button>
        <FormError>{err}</FormError>
        <FormNotice>{notice}</FormNotice>
      </form>
    </AuthCard>
  );
}

function VerifyEmail() {
  const { fbUser, resendVerification, checkVerified, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [cooldown, setCooldown] = useState(0);

  // Re-check when the user comes back to this tab after clicking the link.
  useEffect(() => {
    const onFocus = () => document.visibilityState === 'visible' && checkVerified().catch(() => {});
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkVerified]);

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function check() {
    setBusy(true);
    setErr('');
    setNotice('');
    try {
      if (!(await checkVerified())) setErr("Not verified yet. Click the link in the email, then come back here.");
    } catch (e) {
      setErr(authMessage(e));
    }
    setBusy(false);
  }

  async function resend() {
    setErr('');
    setNotice('');
    try {
      await resendVerification();
      setNotice('Sent! Check your inbox (and spam).');
      setCooldown(60);
    } catch (e) {
      setErr(authMessage(e));
    }
  }

  return (
    <AuthCard
      footer={
        <button className="cursor-pointer text-gold hover:underline" onClick={logout}>Use a different account</button>
      }
    >
      <div className="text-center">
        <div className="mb-2 text-4xl" aria-hidden="true">✉️</div>
        <h2 className="mb-2 font-display text-2xl tracking-wider text-cream">Verify your email</h2>
        <p className="text-sm text-gray-l">
          We sent a verification link to <b className="text-cream">{fbUser?.email}</b>. Click it to activate your account, then come back here. It can take a few minutes; check your Spam folder too.
        </p>
      </div>
      <button className="btn mt-5 w-full" onClick={check} disabled={busy}>
        {busy ? 'Checking…' : "I've verified my email"}
      </button>
      <button className="btn-ghost mt-2 w-full" onClick={resend} disabled={cooldown > 0}>
        {cooldown > 0 ? `Resend email (${cooldown}s)` : 'Resend email'}
      </button>
      <FormError>{err}</FormError>
      <FormNotice>{notice}</FormNotice>
    </AuthCard>
  );
}

function NoTeam() {
  const { fbUser, logout } = useAuth();
  return (
    <AuthCard>
      <div className="text-center">
        <div className="mb-2 text-4xl" aria-hidden="true">⛳</div>
        <h2 className="mb-2 font-display text-2xl tracking-wider text-cream">No team found</h2>
        <p className="text-sm text-gray-l">
          You're signed in as <b className="text-cream">{fbUser?.email}</b>, but no player in the pool has that email.
        </p>
        <p className="mt-3 text-sm text-gray-l">Ask the pool admin to add this email to your player, then refresh this page.</p>
      </div>
      <button className="btn-ghost mt-5 w-full" onClick={() => window.location.reload()}>Refresh</button>
      <button className="btn mt-2 w-full" onClick={logout}>Sign in with a different account</button>
    </AuthCard>
  );
}

function DataError() {
  const { dataError, logout } = useAuth();
  return (
    <AuthCard>
      <div className="text-center">
        <div className="mb-2 text-4xl" aria-hidden="true">⚠️</div>
        <h2 className="mb-2 font-display text-2xl tracking-wider text-cream">Can't load the pool</h2>
        <p className="text-sm text-gray-l">You're signed in, but the pool data couldn't be loaded. Try again in a moment.</p>
        {dataError && <p className="mt-3 break-words font-mono text-xs text-gray-l">{dataError}</p>}
      </div>
      <button className="btn mt-5 w-full" onClick={() => window.location.reload()}>Try again</button>
      <button className="btn-ghost mt-2 w-full" onClick={logout}>Sign out</button>
    </AuthCard>
  );
}
