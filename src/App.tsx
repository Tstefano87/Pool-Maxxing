import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { PoolProvider } from './hooks/usePool';
import { AuthProvider } from './hooks/useAuth';
import { MuiProvider } from './theme/MuiProvider';
import { AppShell } from './components/AppShell';
import { RequireAdmin, RequireAuth } from './components/guards';
import LoginPage from './pages/LoginPage';
import StandingsPage from './pages/StandingsPage';
import TournamentPage from './pages/TournamentPage';
import MyTeamPage from './pages/MyTeamPage';
import HistoryPage from './pages/HistoryPage';
import SettingsPage from './pages/SettingsPage';
import HelpPage from './pages/HelpPage';
import ComingSoonPage from './pages/ComingSoonPage';
import ProfilePage from './pages/ProfilePage';
import EditProfilePage from './pages/EditProfilePage';

export default function App() {
  return (
    <MuiProvider>
    <AuthProvider>
      <PoolProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<RequireAuth><AppShell /></RequireAuth>}>
              <Route index element={<StandingsPage />} />
              <Route path="tournament" element={<TournamentPage />} />
              <Route path="my-team" element={<MyTeamPage />} />
              <Route path="draft" element={<ComingSoonPage title="Draft Room" what="The live draft room" />} />
              <Route path="history/:id?" element={<HistoryPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="profile/edit" element={<EditProfilePage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="help" element={<HelpPage />} />
              <Route path="admin/*" element={<RequireAdmin><ComingSoonPage title="Admin" what="The admin panel" /></RequireAdmin>} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </PoolProvider>
    </AuthProvider>
    </MuiProvider>
  );
}
