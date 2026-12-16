import { useState, type ReactNode } from 'react';
import { Alert, Button, IconButton, InputAdornment, TextField, type TextFieldProps } from '@mui/material';
import VisibilityOffRounded from '@mui/icons-material/VisibilityOffRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { usePool } from '../hooks/usePool';

/** Split screen used by every signed-out screen: brand panel left, form right. */
export function AuthCard({ title, intro, icon, children, footer }: {
  title: string;
  intro?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { pool } = usePool();
  const ti = pool.S.tournInfo;
  const event = [ti.year, ti.tournament].filter(Boolean).join(' ');

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="relative hidden overflow-hidden bg-green-d text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <img
          src="/logo-mark.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -right-32 w-[520px] max-w-none rounded-[80px] opacity-[0.07] grayscale"
        />
        <span className="flex items-center gap-3 font-display text-4xl tracking-[4px]">
          <img src="/logo-mark.png" alt="" className="h-12 w-12 rounded-lg" />
          <span><span className="text-gold">GOLF</span>POOL</span>
        </span>
        <div className="relative max-w-md">
          <p className="font-display text-7xl leading-[0.95] tracking-wide">
            Draft six golfers. Beat your friends.
          </p>
          <p className="mt-5 text-lg text-white/70">
            Snake draft, live scores from every round, and standings that settle themselves on Sunday.
          </p>
        </div>
        <p className="relative text-white/50">{event || 'Fantasy golf with your crew'}</p>
      </section>

      <section className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <span className="mb-10 flex items-center gap-2.5 font-display text-3xl tracking-[3px] lg:hidden">
            <img src="/logo-mark.png" alt="" className="h-10 w-10 rounded-lg" />
            <span><span className="text-gold">GOLF</span><span className="text-cream">POOL</span></span>
          </span>
          {icon && <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green/20 text-gold">{icon}</div>}
          <h1 className="font-display text-5xl leading-none tracking-wide text-cream">{title}</h1>
          {intro && <div className="mt-2 text-lg text-gray-l">{intro}</div>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-gray-l">{footer}</div>}
        </div>
      </section>
    </div>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <Alert severity="error" variant="outlined" sx={{ mt: 2 }}>{children}</Alert>;
}

export function FormNotice({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <Alert severity="success" variant="outlined" sx={{ mt: 2 }}>{children}</Alert>;
}

export function PasswordField(props: TextFieldProps) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      {...props}
      type={show ? 'text' : 'password'}
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                edge="end"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? 'Hide password' : 'Show password'}
                size="small"
              >
                {show ? <VisibilityOffRounded fontSize="small" /> : <VisibilityRounded fontSize="small" />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

export function GoogleButton({ onClick, disabled, label }: { onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <Button
      fullWidth
      size="large"
      variant="outlined"
      color="inherit"
      onClick={onClick}
      disabled={disabled}
      startIcon={
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
      }
      sx={{ borderColor: 'divider', py: 1.1 }}
    >
      {label}
    </Button>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <div className="my-6 flex items-center gap-3">
      <div className="h-px flex-1 bg-line" />
      <span className="text-sm text-gray-l">{label}</span>
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}
