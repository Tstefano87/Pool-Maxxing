import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button, TextField } from '@mui/material';
import { signInAnonymously } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { Loading } from '../components/guards';
import { normalizeScreenCode, openScreen } from '../scoreboard/events';
import { LiveBoard } from './ScoreboardPage';

// A TV with no account: type the tournament's TV code (from "Show on a TV") and the board shows.
// The device signs in anonymously, which only lets it read tournaments it has entered a code for.

async function deviceUid() {
  await auth.authStateReady();
  return (auth.currentUser ?? (await signInAnonymously(auth)).user).uid;
}

const why = (x: any) =>
  x?.code === 'auth/operation-not-allowed' || x?.code === 'auth/admin-restricted-operation'
    ? "TV sign-in isn't turned on for this site yet."
    : "Couldn't reach Pool Maxxing. Check the connection and try again.";

export default function TvPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const [eventId, setEventId] = useState<string | null | undefined>(code ? undefined : null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!code) return setEventId(null);
    let on = true;
    setEventId(undefined);
    setErr('');
    deviceUid()
      .then((uid) => openScreen(code, uid))
      .then(
        (id) => {
          if (!on) return;
          setEventId(id);
          if (!id) setErr('No tournament has that code. Check it and try again.');
        },
        (x) => {
          if (!on) return;
          console.error('[tv]', x);
          setErr(why(x));
          setEventId(null);
        },
      );
    return () => {
      on = false;
    };
  }, [code, attempt]);

  if (eventId === undefined) return <Loading label="Finding the tournament…" />;
  if (eventId) return <LiveBoard id={eventId} missing={`This TV code no longer works. Ask the host for the new one and enter it at ${window.location.host}/tv.`} />;
  const show = (c: string) => {
    document.documentElement.requestFullscreen?.().catch(() => {}); // needs the click itself; Esc leaves full screen
    if (c === code) setAttempt((a) => a + 1);
    else navigate('/tv/' + c);
  };
  return <CodeForm key={code} initial={code ?? ''} err={err} onCode={show} />;
}

function CodeForm({ initial, err, onCode }: { initial: string; err: string; onCode: (code: string) => void }) {
  const [code, setCode] = useState(normalizeScreenCode(initial));
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (code.length === 5) onCode(code);
  };
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-6 text-cream">
      <form onSubmit={submit} className="w-full max-w-sm text-center">
        <p className="font-display text-2xl text-gray-l">Pool Maxxing</p>
        <h1 className="mt-4 font-display text-4xl text-gold">Show a scoreboard</h1>
        <p className="mt-2 text-gray-l">Enter the TV code from the tournament page. No account needed.</p>
        <TextField
          autoFocus value={code} onChange={(x) => setCode(normalizeScreenCode(x.target.value))}
          error={!!err} helperText={err || ' '} placeholder="ABCDE" sx={{ mt: 4 }}
          slotProps={{
            htmlInput: {
              'aria-label': 'TV code', autoComplete: 'off', autoCapitalize: 'characters', spellCheck: false,
              style: { textAlign: 'center', fontSize: '2.5rem', letterSpacing: '0.35em', fontFamily: 'var(--font-mono, monospace)' },
            },
          }}
        />
        <Button type="submit" variant="contained" size="large" fullWidth disabled={code.length < 5} sx={{ mt: 1 }}>Show the board</Button>
      </form>
    </main>
  );
}
