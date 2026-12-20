import { useEffect, useState } from 'react';
import { CircularProgress, InputAdornment, TextField } from '@mui/material';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import { USERNAME_RE, normalizeUsername } from '../domain/profile';
import { isUsernameAvailable } from '../lib/profiles';

type Availability = 'idle' | 'checking' | 'available' | 'taken';

/** Username input that lowercases as you type and checks whether the name is free. */
export function UsernameField({
  value,
  onChange,
  error,
  onAvailability,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
  onAvailability?: (taken: boolean) => void;
}) {
  const [state, setState] = useState<Availability>('idle');
  const name = normalizeUsername(value);
  const valid = USERNAME_RE.test(name);

  useEffect(() => {
    if (!valid) return setState('idle');
    setState('checking');
    let live = true;
    const t = setTimeout(() => {
      isUsernameAvailable(name)
        .then((ok) => {
          if (!live) return;
          setState(ok ? 'available' : 'taken');
          onAvailability?.(!ok);
        })
        .catch(() => live && setState('idle'));
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, valid]);

  const message =
    error || (state === 'taken' ? 'That username is taken.' : state === 'available' ? `@${name} is available` : '3–20 letters, numbers or _');

  return (
    <TextField
      label="Username"
      value={value}
      onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
      autoComplete="username"
      required
      error={!!error || state === 'taken'}
      helperText={message}
      slotProps={{
        htmlInput: { maxLength: 20, autoCapitalize: 'none', spellCheck: false },
        input: {
          startAdornment: <InputAdornment position="start">@</InputAdornment>,
          endAdornment:
            state === 'checking' ? (
              <InputAdornment position="end"><CircularProgress size={16} color="inherit" /></InputAdornment>
            ) : state === 'available' ? (
              <InputAdornment position="end"><CheckCircleRounded fontSize="small" color="success" /></InputAdornment>
            ) : null,
        },
        formHelperText: { sx: state === 'available' && !error ? { color: 'success.main' } : undefined },
      }}
    />
  );
}
