import { IS_TEST_SITE } from '../api/client';
import { useScorerMatches } from '../api/hooks';
import clsx from 'clsx';
import { BrandMark, ThemeToggle } from './ThemeToggle';
import type { ComponentType, SVGProps } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ErrorBoundary } from './ErrorBoundary';
import { useAuth } from '../auth/AuthContext';
import { ShieldIcon, TeamIcon, TrophyIcon, UserIcon, WhistleIcon } from './Icons';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
}

/** Global tabs: lists that lead into a tournament. Tournament tabs live in TournamentLayout. */
function useNavItems(): NavItem[] {
  const { role } = useAuth();
  // Players can also be scorers in a tournament: show Score once they have a match to score.
  const scoring = useScorerMatches(role === 'PLAYER');
  const playerScores = role === 'PLAYER' && (scoring.data?.length ?? 0) > 0;
  const home: NavItem = { to: '/', label: 'Tournaments', icon: TrophyIcon, end: true };
  switch (role) {
    case 'ADMIN':
      return [home, { to: '/scorer', label: 'Score', icon: WhistleIcon }, { to: '/admin', label: 'Admin', icon: ShieldIcon }, { to: '/me/profile', label: 'Profile', icon: UserIcon }];
    case 'SCORER':
      return [home, { to: '/scorer', label: 'Score', icon: WhistleIcon }, { to: '/me', label: 'My tournaments', icon: TeamIcon, end: true }, { to: '/me/profile', label: 'Profile', icon: UserIcon }];
    case 'PLAYER':
      return [
        home,
        ...(playerScores ? [{ to: '/scorer', label: 'Score', icon: WhistleIcon }] : []),
        { to: '/me', label: 'My tournaments', icon: TeamIcon, end: true },
        { to: '/me/profile', label: 'Profile', icon: UserIcon },
      ];
    default:
      return [home];
  }
}

export default function AppShell() {
  const location = useLocation();
  const items = useNavItems();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col">
      {IS_TEST_SITE && (
        <div role="note" className="bg-accent px-4 py-1 text-center text-xs font-extrabold tracking-wide text-accent-on">
          TEST SITE · test database, not the real tournaments
        </div>
      )}
      <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark className="h-8 w-8" />
            <span className="text-[22px] font-extrabold italic tracking-tight">Hoop<span className="text-accent">Nation</span></span>
          </Link>

          {/* Desktop nav */}
          <nav className="ml-6 hidden gap-1 md:flex" aria-label="Main">
            {items.map((it) => (
              <NavLink
                key={it.to}
                to={it.to}
                end={it.end}
                className={({ isActive }) =>
                  clsx('rounded-control px-3 py-2 text-sm font-bold', isActive ? 'bg-raised text-ink' : 'text-muted hover:text-ink')
                }
              >
                {it.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            {user ? (
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="flex min-h-tap items-center gap-2 rounded-control px-2 text-sm font-bold text-muted hover:text-ink"
              >
                <UserIcon width={18} height={18} />
                <span className="hidden sm:inline">{user.name}</span>
                <span className="text-accent">Sign out</span>
              </button>
            ) : (
              <Link to="/login" className="flex min-h-tap items-center px-2 text-sm font-bold text-accent">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 pb-28 md:pb-10">
        <ErrorBoundary resetKey={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>

      {/* Phone bottom tab bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 grid h-[72px] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              clsx('flex flex-col items-center justify-center gap-1 text-[11px] font-bold', isActive ? 'text-accent' : 'text-muted')
            }
          >
            <Icon />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
