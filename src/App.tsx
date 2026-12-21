import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './hooks/useAuth';
import { MuiProvider } from './theme/MuiProvider';
import { AppShell } from './components/AppShell';
import { Loading, RequireAuth } from './components/guards';
import LoginPage from './pages/LoginPage';
import TournamentsPage from './pages/TournamentsPage';
const TournamentPage = lazy(() => import('./pages/TournamentPage'));
const ScoreboardPage = lazy(() => import('./pages/ScoreboardPage'));
const TvPage = lazy(() => import('./pages/TvPage'));
const CreateTournamentPage = lazy(() => import('./pages/CreateTournamentPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const HelpPage = lazy(() => import('./pages/HelpPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const EditProfilePage = lazy(() => import('./pages/EditProfilePage'));

export default function App() {
  return (
    <MuiProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/t/:id/tv" element={<RequireAuth><ScoreboardPage /></RequireAuth>} />
              <Route path="/tv/:code?" element={<TvPage />} />
              <Route element={<RequireAuth><AppShell /></RequireAuth>}>
                <Route index element={<TournamentsPage />} />
                <Route path="new" element={<CreateTournamentPage />} />
                <Route path="t/:id/:tab?" element={<TournamentPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="profile/edit" element={<EditProfilePage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="help" element={<HelpPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </MuiProvider>
  );
}
