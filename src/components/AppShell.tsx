import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { usePool } from '../hooks/usePool';
import { useTheme } from '../hooks/useTheme';

const tabs = [
  { to: '/', label: 'Standings', end: true },
  { to: '/tournament', label: 'Tournament' },
  { to: '/my-team', label: 'My Team' },
  { to: '/draft', label: 'Draft' },
  { to: '/history', label: 'History' },
  { to: '/settings', label: 'Settings' },
  { to: '/help', label: 'Help' },
  { to: '/admin', label: 'Admin', admin: true },
];

export function AppShell() {
  const { session, logout } = useAuth();
  const { status, error } = usePool();
  const { theme, toggle } = useTheme();
  const visible = tabs.filter((t) => !t.admin || session?.isAdmin);

  return (
    <>
      <nav className="sticky top-0 z-[200] bg-[var(--nav-bg)] shadow-[0_2px_20px_rgba(0,0,0,.35)] backdrop-blur-md">
        <div className="mx-auto flex h-11 max-w-[1200px] items-center gap-3 border-b border-line px-4">
          <div className="flex items-center gap-2 font-display text-2xl tracking-[3px] text-gold">
            <img src="/logo-mark.png" alt="" className="h-6 w-6 rounded" />
            GOLF<span className="text-cream">POOL</span>
          </div>
          <div className="flex-1" />
          <span className="max-w-32 truncate font-mono text-xs text-gold-l">
            {session?.user}
            {session?.isAdmin ? ' ★' : ''}
          </span>
          <button className="btn-ghost px-2" onClick={toggle} aria-label="Toggle theme">
            {theme === 'dark' ? '🌙' : '☀️'}
          </button>
          <button className="btn-ghost" onClick={logout}>
            Logout
          </button>
        </div>
        <div className="overflow-x-auto border-b border-line [scrollbar-width:none]">
          <div className="mx-auto flex max-w-[1200px] px-2">
            {visible.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  'whitespace-nowrap border-b-2 px-3.5 py-2.5 font-display text-[0.95rem] tracking-wider transition ' +
                  (isActive ? 'border-gold text-gold' : 'border-transparent text-gray-l hover:text-cream')
                }
              >
                {t.label}
              </NavLink>
            ))}
          </div>
        </div>
      </nav>
      {status !== 'live' && (
        <div className={'px-4 py-1.5 text-center font-mono text-xs ' + (status === 'connecting' ? 'bg-bg3 text-gray-l' : 'bg-red/20 text-red-l')}>
          {status === 'connecting' && 'Connecting to live sync…'}
          {status === 'offline' && '🔴 Offline — showing the last data this device saw'}
          {status === 'error' && '🔴 Firebase error: ' + error}
        </div>
      )}
      <main className="mx-auto max-w-[1200px] px-3.5 pt-5 pb-16">
        <Outlet />
      </main>
    </>
  );
}

export function PageHeader({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: string }) {
  return (
    <header className="mb-4">
      {eyebrow && <p className="font-display text-sm tracking-[3px] text-gold-d">{eyebrow}</p>}
      <h1 className="font-display text-4xl leading-none tracking-wider text-gold">{title}</h1>
      {sub && <p className="mt-1 text-sm text-gray-l">{sub}</p>}
    </header>
  );
}
