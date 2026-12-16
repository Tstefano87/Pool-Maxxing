import { useMemo, type ReactNode } from 'react';
import { CssBaseline, GlobalStyles, StyledEngineProvider, ThemeProvider, createTheme } from '@mui/material';
import { useTheme } from '../hooks/useTheme';

// MUI follows the app's own light/dark switch (useTheme → data-theme on <html>), so there's
// one source of truth. Colors match the CSS variables in index.css.
const palettes = {
  dark: {
    mode: 'dark' as const,
    primary: { main: '#006747', light: '#107d57', dark: '#00553b', contrastText: '#ffffff' },
    secondary: { main: '#2a9d6e', contrastText: '#ffffff' },
    error: { main: '#ff6b7f' },
    success: { main: '#2a9d6e' },
    background: { default: '#262624', paper: '#30302e' },
    text: { primary: '#f2f1ec', secondary: '#b4b2aa' },
    divider: '#45453f',
  },
  light: {
    mode: 'light' as const,
    primary: { main: '#006747', dark: '#004d35', contrastText: '#ffffff' },
    secondary: { main: '#107d57', contrastText: '#ffffff' },
    error: { main: '#ba0c2f' },
    success: { main: '#006747' },
    background: { default: '#f2f2f2', paper: '#ffffff' },
    text: { primary: '#1a1a1a', secondary: '#53565a' },
    divider: '#dcdcd7',
  },
};

function makeTheme(mode: 'dark' | 'light') {
  return createTheme({
    palette: palettes[mode],
    shape: { borderRadius: 4 },
    typography: {
      fontFamily: '"Libre Franklin", Arial, Helvetica, sans-serif',
      fontSize: 14,
      button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 },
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
            borderRadius: 4,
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
