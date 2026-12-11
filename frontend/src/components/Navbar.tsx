import { LogOut, Ticket } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-orange-500 text-black'
        : 'text-zinc-300 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050507]/90 text-white backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
          <Link to={isAuthenticated ? '/events' : '/login'} className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 text-black shadow-lg shadow-orange-500/25">
              <Ticket className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-display text-3xl tracking-wider text-white">EVENTHUB</span>
          </Link>

          <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-2">
            {isAuthenticated ? (
              <>
                <NavLink to="/events" className={navLinkClass}>
                  Events
                </NavLink>
                <NavLink to="/bookings" className={navLinkClass}>
                  My Bookings
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin
                  </NavLink>
                )}

                <div className="ml-1 flex items-center gap-3 border-l border-white/15 pl-3">
                  <span className="hidden text-sm font-medium text-zinc-300 sm:inline">
                    {user?.name}
                    {isAdmin && (
                      <span className="ml-2 inline-flex items-center rounded-full border border-orange-500/40 bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-orange-300">
                        Admin
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-sm font-semibold text-zinc-200 transition-colors hover:border-orange-500/50 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Logout
                  </button>
                </div>
              </>
            ) : (
              <>
                <NavLink to="/login" className={navLinkClass}>
                  Sign In
                </NavLink>
                <Link
                  to="/register"
                  className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-bold text-black shadow-lg shadow-orange-500/20 transition-colors hover:bg-orange-400"
                >
                  Create Account
                </Link>
              </>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}
