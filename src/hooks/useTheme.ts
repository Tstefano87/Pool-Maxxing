import { useSyncExternalStore } from 'react';

// Same storage key ('theme') as the legacy app, so the choice carries over.
type Theme = 'dark' | 'light';
const osTheme = (): Theme => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const listeners = new Set<() => void>();

function current(): Theme {
  return (document.documentElement.getAttribute('data-theme') as Theme) || osTheme();
}
function set(t: Theme) {
  document.documentElement.setAttribute('data-theme', t);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#1c1c1b' : '#006747');
  listeners.forEach((l) => l());
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  if (!localStorage.getItem('theme')) set(e.matches ? 'dark' : 'light');
});

export function useTheme() {
  const theme = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    current,
  );
  return {
    theme,
    pinned: !!localStorage.getItem('theme'),
    toggle: () => {
      const next = theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('theme', next);
      set(next);
    },
    reset: () => {
      localStorage.removeItem('theme');
      set(osTheme());
    },
  };
}
