import { Navigate, Route, Routes } from 'react-router-dom';
import AppShell from './components/AppShell';
import TournamentLayout from './components/TournamentLayout';
import RequireRole from './auth/RequireRole';
import HomePage from './pages/HomePage';
import TournamentOverviewPage from './pages/TournamentOverviewPage';
import TournamentMatchesPage from './pages/TournamentMatchesPage';
import StandingsPage from './pages/StandingsPage';
import TournamentTeamsPage from './pages/TournamentTeamsPage';
import TournamentResultsPage from './pages/TournamentResultsPage';
import TournamentStatsPage from './pages/TournamentStatsPage';
import PlayerPage from './pages/PlayerPage';
import ProfilePage from './pages/ProfilePage';
import MatchLivePage from './pages/MatchLivePage';
import ScorerConsolePage from './pages/ScorerConsolePage';
import RegisterPage from './pages/RegisterPage';
import MyTournamentsPage from './pages/MyTournamentsPage';
import MyTeamPage from './pages/MyTeamPage';
import RosterManagerPage from './pages/RosterManagerPage';
import ScorerHomePage from './pages/ScorerHomePage';
import AdminHomePage from './pages/AdminHomePage';
import CreateTournamentPage, { EditTournamentPage } from './pages/CreateTournamentPage';
import AdminTournamentPage from './pages/AdminTournamentPage';
import CustomMatchPage from './pages/CustomMatchPage';
import LoginPage from './pages/LoginPage';
import PrivacyPage from './pages/PrivacyPage';
import OverlayPage, { CourtOverlayPage } from './pages/OverlayPage';
import NotFoundPage from './pages/NotFoundPage';

/**
 * Everything hangs off a tournament: /t/:tournamentId/...
 * The only screens outside a tournament are the lists that lead into one
 * (home, my tournaments, my matches, admin).
 */
export default function App() {
  return (
    <Routes>
      {/* Live-stream overlays (PRISM / OBS browser source): no app chrome, transparent. */}
      <Route path="overlay/m/:matchId" element={<OverlayPage />} />
      <Route path="overlay/t/:tournamentId" element={<CourtOverlayPage />} />

      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="privacy" element={<PrivacyPage />} />

        {/* Tournament (public) */}
        <Route path="t/:tournamentId" element={<TournamentLayout />}>
          <Route index element={<TournamentOverviewPage />} />
          <Route path="matches" element={<TournamentMatchesPage />} />
          <Route path="standings" element={<StandingsPage />} />
          <Route path="teams" element={<TournamentTeamsPage />} />
          <Route path="results" element={<TournamentResultsPage />} />
          <Route path="stats" element={<TournamentStatsPage />} />
          <Route element={<RequireRole roles={['PLAYER', 'SCORER']} />}>
            <Route path="team" element={<MyTeamPage />} />
            <Route path="team/roster" element={<RosterManagerPage />} />
          </Route>
        </Route>
        <Route path="t/:tournamentId/m/:matchId" element={<MatchLivePage />} />
        <Route path="players/:key" element={<PlayerPage />} />

        {/* Player */}
        <Route element={<RequireRole roles={['PLAYER', 'SCORER']} />}>
          <Route path="t/:tournamentId/register" element={<RegisterPage />} />
          <Route path="me" element={<MyTournamentsPage />} />
          <Route path="me/stats" element={<Navigate to="/me/profile?tab=stats" replace />} />
        </Route>

        {/* Everyone signed in: their account, teams and stats */}
        <Route element={<RequireRole roles={['PLAYER', 'SCORER', 'ADMIN']} />}>
          <Route path="me/profile" element={<ProfilePage />} />
        </Route>

        {/* Scorer: assigned matches across all tournaments */}
        <Route element={<RequireRole roles={['SCORER', 'PLAYER']} />}>
          <Route path="scorer" element={<ScorerHomePage />} />
        </Route>

        {/* Admin */}
        <Route element={<RequireRole roles={['ADMIN']} />}>
          <Route path="admin" element={<AdminHomePage />} />
          <Route path="admin/t/new" element={<CreateTournamentPage />} />
          <Route path="admin/custom/new" element={<CustomMatchPage />} />
          <Route path="admin/t/:tournamentId" element={<AdminTournamentPage />} />
          <Route path="admin/t/:tournamentId/edit" element={<EditTournamentPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Scorer console is full-screen, no app chrome */}
      <Route element={<RequireRole roles={['SCORER', 'PLAYER']} />}>
        <Route path="t/:tournamentId/m/:matchId/score" element={<ScorerConsolePage />} />
      </Route>
    </Routes>
  );
}
