import type { ReactNode } from 'react';
import { usePool } from '../hooks/usePool';

/** Centered branded card used by every signed-out screen. */
export function AuthCard({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const { pool } = usePool();
  const ti = pool.S.tournInfo;
  const tagline = ti.tournament ? `${ti.year || ''} ${ti.tournament} Edition`.trim() : 'Fantasy Golf Pool';
  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--bg-deep),var(--bg))] p-4">
      <div className="w-full max-w-sm">
        <div className="card p-7">
          <div className="mb-6 text-center">
            <img src="/logo-mark.png" alt="" className="mx-auto mb-3 h-16 w-16 rounded-xl" />
            <h1 className="font-display text-5xl leading-none tracking-[4px] text-gold">
              GOLF<span className="text-cream">POOL</span>
            </h1>
            <p className="mt-1 font-mono text-xs uppercase tracking-widest text-gray-l">{tagline}</p>
          </div>
          {children}
        </div>
        {footer && <div className="mt-4 text-center text-sm text-gray-l">{footer}</div>}
      </div>
    </div>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-3 rounded-md border border-red/40 bg-red/10 px-3 py-2 text-center text-sm text-red-l">
      {children}
    </p>
  );
}

export function FormNotice({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="status" className="mt-3 rounded-md border border-green-l/40 bg-green-l/10 px-3 py-2 text-center text-sm text-green-l">
      {children}
    </p>
  );
}

export function GoogleButton({ onClick, disabled, label }: { onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-[#1f1f1f] transition hover:bg-[#f2f2f2] disabled:cursor-not-allowed disabled:opacity-60"
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {label}
    </button>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <div className="my-4 flex items-center gap-3">
      <div className="h-px flex-1 bg-line" />
      <span className="font-mono text-[0.65rem] uppercase tracking-widest text-gray-l">{label}</span>
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}
