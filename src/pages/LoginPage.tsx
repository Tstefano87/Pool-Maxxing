import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router';
import { authMessage, useAuth } from '../hooks/useAuth';
import { Alert, Button, Checkbox, FormControlLabel, Link, TextField } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import MarkEmailUnreadRounded from '@mui/icons-material/MarkEmailUnreadRounded';
import PersonSearchRounded from '@mui/icons-material/PersonSearchRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { AuthCard, Divider, FormError, FormNotice, GoogleButton, PasswordField } from '../components/AuthCard';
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
  const intro =
    mode === 'signin'
      ? 'Check the standings, your team and the draft.'
      : mode === 'signup'
        ? "Use the email the pool admin has for you. That's how your account finds your team."
        : "Enter your account email and we'll send you a link to choose a new password.";

  return (
    <AuthCard
      title={title}
      intro={intro}
      footer={
        mode === 'signin' ? (
          <>New to the pool? <Link component="button" type="button" color="secondary" onClick={() => go('signup')}>Create an account</Link></>
        ) : (
          <Link component="button" type="button" color="secondary" onClick={() => go('signin')} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
            <ArrowBackRounded fontSize="small" /> Back to sign in
          </Link>
        )
      }
    >
      {mode !== 'forgot' && !isAuthHost() && (
        <Alert severity="info" variant="outlined" sx={{ mb: 3 }}>
          Preview link: Google sign-in only works on the live site. Use your email and password here.
        </Alert>
      )}
      {mode !== 'forgot' && isAuthHost() && (
        <>
          <GoogleButton
            disabled={busy}
            label={mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}
            onClick={() => run(signInWithGoogle)}
          />
          <Divider label="or use your email" />
        </>
      )}

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <TextField
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
          autoFocus
          slotProps={{ htmlInput: { inputMode: 'email' } }}
        />
        {mode !== 'forgot' && (
          <PasswordField
            label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            required
            helperText={mode === 'signup' ? 'At least 8 characters' : undefined}
          />
        )}
        {mode === 'signup' && (
          <PasswordField
            label="Confirm password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            required
            error={!!confirm && confirm !== password}
            helperText={confirm && confirm !== password ? "Passwords don't match" : ' '}
          />
        )}
        {mode === 'signin' && (
          <div className="-my-1 flex items-center justify-between">
            <FormControlLabel
              control={<Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} color="secondary" />}
              label="Keep me signed in"
            />
            <Link component="button" type="button" color="secondary" onClick={() => go('forgot')}>
              Forgot password?
            </Link>
          </div>
        )}
        <Button type="submit" variant="contained" size="large" disabled={busy || !email.trim()} sx={{ py: 1.2 }}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
        </Button>
      </form>
      <FormError>{err}</FormError>
      <FormNotice>{notice}</FormNotice>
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
      icon={<MarkEmailUnreadRounded />}
      title="Verify your email"
      intro={
        <>
          We sent a link to <b className="text-cream">{fbUser?.email}</b>. Click it, then come back here. It can take a
          few minutes, so check Spam too.
        </>
      }
      footer={<Link component="button" type="button" color="secondary" onClick={logout}>Use a different account</Link>}
    >
      <div className="flex flex-col gap-2">
        <Button variant="contained" size="large" onClick={check} disabled={busy} sx={{ py: 1.2 }}>
          {busy ? 'Checking…' : "I've verified my email"}
        </Button>
        <Button variant="outlined" color="inherit" onClick={resend} disabled={cooldown > 0} sx={{ borderColor: 'divider' }}>
          {cooldown > 0 ? `Resend email (${cooldown}s)` : 'Resend email'}
        </Button>
      </div>
      <FormError>{err}</FormError>
      <FormNotice>{notice}</FormNotice>
    </AuthCard>
  );
}

function NoTeam() {
  const { fbUser, logout } = useAuth();
  return (
    <AuthCard
      icon={<PersonSearchRounded />}
      title="No team found"
      intro={
        <>
          You're signed in as <b className="text-cream">{fbUser?.email}</b>, but no player in the pool has that email. Ask
          the pool admin to add it to your player, then refresh.
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <Button variant="contained" size="large" startIcon={<RefreshRounded />} onClick={() => window.location.reload()} sx={{ py: 1.2 }}>
          Refresh
        </Button>
        <Button variant="outlined" color="inherit" onClick={logout} sx={{ borderColor: 'divider' }}>
          Sign in with a different account
        </Button>
      </div>
    </AuthCard>
  );
}

function DataError() {
  const { dataError, logout } = useAuth();
  return (
    <AuthCard
      icon={<ErrorOutlineRounded />}
      title="Can't load the pool"
      intro="You're signed in, but the pool data didn't load. Try again in a moment."
    >
      {dataError && <Alert severity="error" variant="outlined" sx={{ mb: 2 }}>{dataError}</Alert>}
      <div className="flex flex-col gap-2">
        <Button variant="contained" size="large" startIcon={<RefreshRounded />} onClick={() => window.location.reload()} sx={{ py: 1.2 }}>
          Try again
        </Button>
        <Button variant="outlined" color="inherit" onClick={logout} sx={{ borderColor: 'divider' }}>Sign out</Button>
      </div>
    </AuthCard>
  );
}
