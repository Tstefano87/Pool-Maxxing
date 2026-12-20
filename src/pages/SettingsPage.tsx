import { Button } from '@mui/material';
import DarkModeRounded from '@mui/icons-material/DarkModeRounded';
import LightModeRounded from '@mui/icons-material/LightModeRounded';
import { PageHeader } from '../components/AppShell';
import { useTheme } from '../hooks/useTheme';

export default function SettingsPage() {
  const { theme, pinned, toggle, reset } = useTheme();

  return (
    <section className="max-w-xl">
      <PageHeader title="My Settings" sub="Appearance on this device. Your account is on your Profile." />

      <div className="card">
        <div className="card-hd"><h2>Appearance</h2></div>
        <div className="flex items-center justify-between gap-3 p-4">
          <div>
            <div className="flex items-center gap-1.5 font-semibold">
              {theme === 'dark' ? <DarkModeRounded fontSize="small" /> : <LightModeRounded fontSize="small" />}
              {theme === 'dark' ? 'Dark mode' : 'Light mode'}
            </div>
            <div className="text-xs text-gray-l">{pinned ? 'Set on this device' : 'Following your system setting'}</div>
          </div>
          <div className="flex gap-2">
            {pinned && <Button color="inherit" onClick={reset}>Use system</Button>}
            <Button variant="outlined" color="secondary" onClick={toggle}>Switch to {theme === 'dark' ? 'light' : 'dark'}</Button>
          </div>
        </div>
      </div>

    </section>
  );
}

