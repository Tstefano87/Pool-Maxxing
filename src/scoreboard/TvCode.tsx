import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import CastRounded from '@mui/icons-material/CastRounded';
import { authMessage } from '../hooks/useAuth';
import { newScreenCode, type EventDoc } from './events';

/** "Show on a TV": the code a TV enters at /tv to show this leaderboard without an account. The host makes it. */
export function TvCode({ e, isHost }: { e: EventDoc; isHost: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const site = window.location.host + '/tv';
  const make = async () => {
    setBusy(true);
    setErr('');
    try {
      await newScreenCode(e);
    } catch (x) {
      setErr(authMessage(x));
    }
    setBusy(false);
  };
  return (
    <>
      <Button color="inherit" startIcon={<CastRounded />} onClick={() => setOpen(true)}>Show on a TV</Button>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Show on a TV</DialogTitle>
        <DialogContent>
          {e.screenCode ? (
            <>
              <p className="text-gray-l">On the TV's browser, go to <strong className="text-cream">{site}</strong> and enter</p>
              <p className="my-5 text-center font-mono text-5xl tracking-[0.3em] text-gold">{e.screenCode}</p>
              <p className="text-sm text-gray-l">
                No account needed: the TV can only show this leaderboard.{isHost && ' A new code stops TVs using this one.'}
              </p>
            </>
          ) : (
            <p className="text-gray-l">
              {isHost
                ? `Make a code, then enter it at ${site} on any TV or computer. No account needed.`
                : 'The host can make a TV code for this tournament.'}
            </p>
          )}
          {err && <Alert severity="error" variant="outlined" sx={{ mt: 2 }}>{err}</Alert>}
        </DialogContent>
        <DialogActions>
          {isHost && <Button color="inherit" disabled={busy} onClick={make}>{e.screenCode ? 'New code' : 'Make a TV code'}</Button>}
          <Button variant="contained" onClick={() => setOpen(false)}>Done</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
