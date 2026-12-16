import { useMemo, type ReactNode } from 'react';
import { CssBaseline, GlobalStyles, StyledEngineProvider, ThemeProvider, createTheme } from '@mui/material';
import { useTheme } from '../hooks/useTheme';

// MUI follows the app's own light/dark switch (useTheme → data-theme on <html>), so there's
// one source of truth. Colors match the CSS variables in index.css.
const palettes = {
  dark: {
    mode: 'dark' as const,
    primary: { main: '#2fa05a', dark: '#1d6b3e', contrastText: '#ffffff' },
    secondary: { main: '#c9a84c', contrastText: '#0d1a10' },
    error: { main: '#e05555' },
    success: { main: '#4ade80' },
    background: { default: '#0d1a10', paper: '#111f15' },
    text: { primary: '#f0ead8', secondary: '#8a9e90' },
    divider: '#243d2a',
  },
  light: {
    mode: 'light' as const,
    primary: { main: '#1d6b3e', dark: '#14512d', contrastText: '#ffffff' },
    secondary: { main: '#8a6418', contrastText: '#ffffff' },
    error: { main: '#b83030' },
    success: { main: '#15803d' },
    background: { default: '#f5f0e8', paper: '#faf7f2' },
    text: { primary: '#1a2a1e', secondary: '#4a5a50' },
    divider: '#d6ccb8',
  },
};

function makeTheme(mode: 'dark' | 'light') {
  return createTheme({
    palette: palettes[mode],
    shape: { borderRadius: 8 },
    typography: {
      fontFamily: '"Crimson Pro", Georgia, serif',
      fontSize: 15,
      button: { textTransform: 'none', fontWeight: 600, fontSize: '1rem', letterSpacing: 0 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { paddingInline: 18 } },
      },
      MuiTextField: { defaultProps: { fullWidth: true, variant: 'outlined' } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundColor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.03)' : '#ffffff',
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: theme.palette.secondary.main },
          }),
        },
      },
      MuiInputLabel: {
        styleOverrides: { root: ({ theme }) => ({ '&.Mui-focused': { color: theme.palette.secondary.main } }) },
      },
      MuiAlert: { styleOverrides: { root: { alignItems: 'center' } } },
    },
  });
}

export function MuiProvider({ children }: { children: ReactNode }) {
  const { theme: mode } = useTheme();
  const theme = useMemo(() => makeTheme(mode), [mode]);
  return (
    // enableCssLayer puts MUI's styles in a `mui` CSS layer. MUI injects its styles at the top
    // of <head>, so the layer order has to be its first global style: Tailwind base < MUI <
    // Tailwind utilities (utility classes can still adjust MUI components).
    <StyledEngineProvider enableCssLayer>
      <GlobalStyles styles="@layer theme, base, mui, components, utilities;" />
      <ThemeProvider theme={theme}>
        <CssBaseline enableColorScheme />
        {children}
      </ThemeProvider>
    </StyledEngineProvider>
  );
}
