import { useState, type ReactElement } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Drawer, IconButton, Tooltip } from '@mui/material';
import AdminPanelSettingsRounded from '@mui/icons-material/AdminPanelSettingsRounded';
import ChecklistRounded from '@mui/icons-material/ChecklistRounded';
import CloudOffRounded from '@mui/icons-material/CloudOffRounded';
import DarkModeRounded from '@mui/icons-material/DarkModeRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import GolfCourseRounded from '@mui/icons-material/GolfCourseRounded';
import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import LeaderboardRounded from '@mui/icons-material/LeaderboardRounded';
import LightModeRounded from '@mui/icons-material/LightModeRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import MenuRounded from '@mui/icons-material/MenuRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import SportsGolfRounded from '@mui/icons-material/SportsGolfRounded';
import { useAuth } from '../hooks/useAuth';
import { usePool } from '../hooks/usePool';
import { useTheme } from '../hooks/useTheme';
import { fmtScore, money } from '../domain/format';
import { fullName } from '../domain/profile';
import { Avatar } from './Avatar';

type NavItem = { to: string; label: string; icon: ReactElement; end?: boolean; admin?: boolean; tab?: boolean };

const NAV: NavItem[] = [
  { to: '/', label: 'Standings', icon: <LeaderboardRounded />, end: true, tab: true },
  { to: '/tournament', label: 'Tournament', icon: <GolfCourseRounded />, tab: true },
  { to: '/my-team', label: 'My Team', icon: <SportsGolfRounded />, tab: true },
  { to: '/draft', label: 'Draft', icon: <ChecklistRounded />, tab: true },
  { to: '/history', label: 'History', icon: <HistoryRounded /> },
  { to: '/profile', label: 'Profile', icon: <PersonRounded />, tab: true },
  { to: '/settings', label: 'Settings', icon: <SettingsRounded /> },
  { to: '/help', label: 'Help', icon: <HelpOutlineRounded /> },
  { to: '/admin', label: 'Admin', icon: <AdminPanelSettingsRounded />, admin: true },
];

const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');

function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={'flex items-center gap-2.5 whitespace-nowrap font-display leading-none text-white ' + className}>
      <img src="/logo-on-dark.png" alt="" className="h-[1.9em] w-auto" />
      <span>Pool Maxxing</span>
    </span>
  );
}

function SideNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5 px-3">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            'relative flex items-center gap-3 rounded-md px-3 py-2.5 text-[0.95rem] font-semibold transition-colors ' +
            (isActive ? 'bg-white/12 text-white' : 'text-white/70 hover:bg-white/6 hover:text-white')
          }
        >
          {({ isActive }) => (
            <>
              {isActive && <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-yellow" />}
              <span className={'flex ' + (isActive ? 'text-yellow' : '')}>{item.icon}</span>
              {item.label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

/** Your team at a glance: where you stand right now. */
function YouCard() {
  const { session } = useAuth();
  const { pool } = usePool();
  if (!session) return null;
  const ranked = pool.rankedTeams();
  const i = ranked.findIndex((r) => r.name === session.user);
  const me = ranked[i];
  const live = me?.hasPicks;
  const score = live ? (pool.isEarnings() ? money(me.val as number) : fmtScore(me.val)) : null;

  return (
    <Link
      to="/profile"
      className="-m-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1.5 transition-colors hover:bg-white/10"
      title="Your profile"
    >
      <Avatar name={fullName(session.profile) || session.user} photo={session.profile.photoUrl} size={40} border="var(--yellow)" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-white">{fullName(session.profile) || session.user}</span>
        <span className="block truncate text-sm text-white/60">
          {live ? `${ordinal(i + 1)} of ${ranked.length}` : 'Waiting for the draft'}
        </span>
      </span>
      {score && <span className="font-display text-2xl leading-none tracking-wider text-gold">{score}</span>}
    </Link>
  );
}

function ThemeButton({ className = '' }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <Tooltip title={label}>
      <IconButton onClick={toggle} aria-label={label} className={className} sx={{ color: 'inherit' }}>
        {theme === 'dark' ? <LightModeRounded fontSize="small" /> : <DarkModeRounded fontSize="small" />}
      </IconButton>
    </Tooltip>
  );
}

function SignOutButton() {
  const { logout } = useAuth();
  return (
    <Tooltip title="Sign out">
      <IconButton onClick={logout} aria-label="Sign out" sx={{ color: 'inherit' }}>
        <LogoutRounded fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}

function StatusBar() {
  const { status, error } = usePool();
  if (status === 'live' || status === 'idle') return null;
  if (status === 'connecting')
    return <div className="bg-bg3 px-4 py-1.5 text-center text-sm text-gray-l">Connecting to the pool…</div>;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-red/15 px-4 py-1.5 text-sm text-red-l">
      {status === 'offline' ? <CloudOffRounded fontSize="small" /> : <ErrorOutlineRounded fontSize="small" />}
      {status === 'offline' ? "You're offline. Showing the last scores this device saw." : `Couldn't load the pool: ${error}`}
    </div>
  );
}

export function AppShell() {
  const { session } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const items = NAV.filter((n) => !n.admin || session?.isAdmin);
  const wide = pathname.startsWith('/tournament');

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col bg-sidebar text-white lg:flex">
        <Link to="/" className="px-5 pb-8 pt-7 text-[1.5rem]" aria-label="Pool Maxxing home">
          <Wordmark />
        </Link>
        <SideNav items={items} />
        <div className="mt-auto border-t border-white/10 p-4">
          <div className="mb-3 flex items-center justify-between text-white/70">
            <span className="text-sm">Appearance</span>
            <ThemeButton />
          </div>
          <div className="flex items-center gap-2">
            <YouCard />
            <span className="text-white/60">
              <SignOutButton />
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-sidebar px-2 text-white lg:hidden">
        <span className="flex items-center">
          <IconButton aria-label="Open menu" onClick={() => setMenuOpen(true)} sx={{ color: 'inherit' }}>
            <MenuRounded />
          </IconButton>
          <Link to="/" className="text-xl" aria-label="Pool Maxxing home">
            <Wordmark />
          </Link>
        </span>
        <span className="flex items-center text-white/80">
          <ThemeButton />
          <SignOutButton />
        </span>
      </header>

      <Drawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        slotProps={{ paper: { sx: { width: 280, bgcolor: 'var(--sidebar)', color: '#fff', backgroundImage: 'none' } } }}
      >
        <div className="px-5 pb-6 pt-6 text-[1.5rem]">
          <Wordmark />
        </div>
        <SideNav items={items} onNavigate={() => setMenuOpen(false)} />
        <div className="mt-auto flex items-center border-t border-white/10 p-4" onClick={() => setMenuOpen(false)}>
          <YouCard />
        </div>
      </Drawer>

      <div className="min-w-0">
        <StatusBar />
        <main className="px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
          <div className={'mx-auto ' + (wide ? 'max-w-6xl' : 'max-w-5xl')}>
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile tab bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-bg2 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {items
          .filter((n) => n.tab)
          .map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                'flex flex-col items-center gap-0.5 py-2 text-xs font-semibold ' + (isActive ? 'text-gold' : 'text-gray-l')
              }
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
      </nav>
    </div>
  );
}

export function PageHeader({ eyebrow, title, sub }: { eyebrow?: string; title: string; sub?: string }) {
  return (
    <header className="mb-6">
      {eyebrow && <p className="font-display text-base text-gold-d">{eyebrow}</p>}
      <h1 className="font-display text-5xl leading-none tracking-wider text-cream">{title}</h1>
      {sub && <p className="mt-2 text-gray-l">{sub}</p>}
    </header>
  );
}
