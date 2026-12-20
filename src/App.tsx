import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { PoolProvider } from './hooks/usePool';
import { AuthProvider } from './hooks/useAuth';
import { MuiProvider } from './theme/MuiProvider';
import { AppShell } from './components/AppShell';
import { Loading, RequireAdmin, RequireAuth, RequirePool } from './components/guards';
import LoginPage from './pages/LoginPage';
import StandingsPage from './pages/StandingsPage';
const TournamentPage = lazy(() => import('./pages/TournamentPage'));
const MyTeamPage = lazy(() => import('./pages/MyTeamPage'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));
const PoolRecordPage = lazy(() => import('./pages/PoolHistoryPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const HelpPage = lazy(() => import('./pages/HelpPage'));
const ComingSoonPage = lazy(() => import('./pages/ComingSoonPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const PoolsPage = lazy(() => import('./pages/PoolsPage'));
const DraftPage = lazy(() => import('./pages/DraftPage'));
const CreatePoolPage = lazy(() => import('./pages/CreatePoolPage'));
const EditProfilePage = lazy(() => import('./pages/EditProfilePage'));

export default function App() {
  return (
    <MuiProvider>
    <AuthProvider>
      <PoolProvider>
        <BrowserRouter>
          <Suspense fallback={<Loading label="Loading…" />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<RequireAuth><AppShell /></RequireAuth>}>
              <Route index element={<RequirePool><StandingsPage /></RequirePool>} />
              <Route path="tournament" element={<RequirePool><TournamentPage /></RequirePool>} />
              <Route path="my-team" element={<RequirePool><MyTeamPage /></RequirePool>} />
              <Route path="draft" element={<RequirePool><DraftPage /></RequirePool>} />
              <Route path="history/pool/:poolId" element={<PoolRecordPage />} />
              <Route path="history/:id?" element={<HistoryPage />} />
              <Route path="pools" element={<PoolsPage />} />
              <Route path="pools/new" element={<CreatePoolPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="profile/edit" element={<EditProfilePage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="help" element={<HelpPage />} />
              <Route path="admin/*" element={<RequireAdmin><ComingSoonPage title="Admin" what="The admin panel" /></RequireAdmin>} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </PoolProvider>
    </AuthProvider>
    </MuiProvider>
  );
}
