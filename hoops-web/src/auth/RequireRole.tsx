import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import type { Role } from '../api/types';
import { useAuth } from './AuthContext';

/**
 * UI-side guard only: it hides screens a role can't use. The Spring Boot API
 * must still enforce every rule (@PreAuthorize + scoped checks such as
 * "is this scorer assigned to this match" or "is this player captain of this team").
 */
export default function RequireRole({ roles }: { roles: Role[] }) {
  const { user, role } = useAuth();
  const location = useLocation();
  // Pass the parent's outlet context through (e.g. the tournament from TournamentLayout), or child pages get nothing.
  const context = useOutletContext();

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role !== 'ADMIN' && !roles.includes(role)) return <Navigate to="/" replace />;
  return <Outlet context={context} />;
}
