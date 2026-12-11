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
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-violet-600 text-white'
        : 'text-slate-200 hover:bg-slate-800 hover:text-white'
    }`;

  return (
    <header className="bg-slate-900 text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
          <Link to={isAuthenticated ? '/events' : '/login'} className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-violet-600 text-white font-bold text-lg shadow-sm">
              E
            </span>
            <span className="text-xl font-bold tracking-tight text-white">EventHub</span>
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

                <div className="flex items-center gap-3 pl-2 ml-1 border-l border-slate-700">
                  <span className="hidden sm:inline text-sm text-slate-300">
                    {user?.name}
                    {isAdmin && (
                      <span className="ml-1.5 inline-flex items-center rounded-full bg-violet-500/20 px-2 py-0.5 text-xs font-medium text-violet-200">
                        Admin
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-lg bg-slate-800 px-3.5 py-2 text-sm font-medium text-slate-100 border border-slate-700 hover:bg-slate-700 transition-colors cursor-pointer"
                  >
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
                  className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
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
