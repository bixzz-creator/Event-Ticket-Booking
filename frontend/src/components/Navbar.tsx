import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { LogOut, Menu, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  isCelebrationSoundMuted,
  setCelebrationSoundMuted,
  subscribeSoundPreference,
} from '../utils/celebrationSound';
import { BrandLogo } from './BrandLogo';
import { Button } from './Button';
import { NotificationBell } from './NotificationBell';

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isCelebrationSoundMuted());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => subscribeSoundPreference(setSoundMuted), []);

  // Automatically close mobile drawer whenever route changes
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  // Sleek dark translucent header over immersive full-bleed 3D routes (/login, /register, /events)
  const isImmersiveRoute =
    pathname === '/login' || pathname === '/register' || pathname === '/events';

  function handleLogout() {
    setMobileMenuOpen(false);
    logout();
    // Run after ProtectedRoute's <Navigate to="/login"> effect so logout always ends on "/".
    window.setTimeout(() => {
      navigate('/', { replace: true });
    }, 0);
  }

  function handleToggleSound() {
    setCelebrationSoundMuted(!soundMuted);
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex min-h-10 items-center justify-center rounded-[5px] px-3 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 whitespace-nowrap ${
      isImmersiveRoute
        ? isActive
          ? 'bg-[#0D5C63] text-[#FFFCF7] ring-1 ring-[#FFFCF7]/25 focus-visible:ring-[#FFFCF7]'
          : 'text-[#FFFCF7]/85 hover:bg-[#FFFCF7]/12 hover:text-[#FFFCF7] focus-visible:ring-[#FFFCF7]'
        : isActive
          ? 'bg-[#0D5C63] text-[#FFFCF7] focus-visible:ring-[#0D5C63]'
          : 'text-[#121316]/80 hover:bg-[#EFEAE0] hover:text-[#121316] focus-visible:ring-[#0D5C63]'
    }`;

  const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 w-full items-center rounded-[5px] border-[1.5px] px-3.5 text-sm font-semibold transition-colors ${
      isActive
        ? 'border-[#121316] bg-[#0D5C63] text-[#FFFCF7]'
        : isImmersiveRoute
          ? 'border-[#FFFCF7]/15 bg-[#FFFCF7]/6 text-[#FFFCF7] hover:bg-[#FFFCF7]/14'
          : 'border-[#121316]/15 bg-[#FFFCF7] text-[#121316] hover:bg-[#EFEAE0]'
    }`;

  return (
    <header
      className={`sticky top-0 z-40 border-b backdrop-blur-md transition-colors ${
        isImmersiveRoute
          ? 'border-[#FFFCF7]/12 bg-[#121316]/80 text-[#FFFCF7]'
          : 'border-[#121316]/15 bg-[#F7F3EC]/96 text-[#121316]'
      }`}
    >
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="flex min-h-14 items-center justify-between gap-2 py-2">
          <Link
            to={isAuthenticated ? '/events' : '/'}
            className={`group inline-flex min-h-11 items-center rounded-[5px] focus:outline-none focus-visible:ring-2 ${
              isImmersiveRoute ? 'focus-visible:ring-[#FFFCF7]' : 'focus-visible:ring-[#0D5C63]'
            }`}
          >
            <BrandLogo inverted={isImmersiveRoute} size="sm" />
          </Link>

          {/* Desktop / Tablet Navigation (md and above) */}
          <nav
            aria-label="Main navigation"
            className="hidden items-center justify-end gap-2 md:flex"
          >
            {isAuthenticated ? (
              <>
                <NavLink to="/events" className={navLinkClass}>
                  Events
                </NavLink>
                <NavLink to="/bookings" className={navLinkClass}>
                  My Bookings
                </NavLink>
                <NavLink to="/account" className={navLinkClass}>
                  Account
                </NavLink>
                <NavLink to="/support" className={navLinkClass}>
                  Support
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin
                  </NavLink>
                )}

                <div
                  className={`ml-1 flex items-center gap-2 border-l pl-2.5 ${
                    isImmersiveRoute ? 'border-[#FFFCF7]/15' : 'border-[#121316]/15'
                  }`}
                >
                  <span
                    className={`hidden items-center gap-2 text-sm font-medium lg:inline-flex ${
                      isImmersiveRoute ? 'text-[#FFFCF7]/85' : 'text-[#121316]/80'
                    }`}
                  >
                    <span className="max-w-[130px] truncate">{user?.name}</span>
                    {isAdmin && (
                      <span
                        className={`inline-flex items-center rounded-[4px] px-2 py-0.5 text-xs font-semibold ${
                          isImmersiveRoute
                            ? 'bg-[#0D5C63] text-[#FFFCF7] ring-1 ring-[#FFFCF7]/25'
                            : 'bg-[#0D5C63] text-[#FFFCF7]'
                        }`}
                      >
                        Admin
                      </span>
                    )}
                  </span>

                  <NotificationBell immersive={isImmersiveRoute} />

                  <Button
                    variant={isImmersiveRoute ? 'on-dark' : 'secondary'}
                    size="icon"
                    onClick={handleToggleSound}
                    aria-label={
                      soundMuted ? 'Unmute celebration sound' : 'Mute celebration sound'
                    }
                    aria-pressed={soundMuted}
                    title={soundMuted ? 'Celebration sound muted' : 'Celebration sound on'}
                    className="h-10 w-10"
                  >
                    {soundMuted ? (
                      <VolumeX className="h-4 w-4 text-[#555861]" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
                    )}
                  </Button>

                  <Button
                    variant={isImmersiveRoute ? 'on-dark' : 'secondary'}
                    size="sm"
                    onClick={handleLogout}
                    className="h-10 px-3.5 text-sm"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Logout
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2.5">
                <NavLink
                  to="/login"
                  className={({ isActive }) =>
                    `btn-eh btn-eh-sm h-10 px-4 text-sm ${
                      isActive ? 'btn-eh-primary' : isImmersiveRoute ? 'btn-eh-on-dark' : 'btn-eh-paper'
                    }`
                  }
                >
                  Sign In
                </NavLink>
                <NavLink
                  to="/register"
                  className={({ isActive }) =>
                    `btn-eh btn-eh-sm h-10 px-4 text-sm ${
                      isActive || pathname === '/'
                        ? 'btn-eh-primary'
                        : isImmersiveRoute
                          ? 'btn-eh-on-dark'
                          : 'btn-eh-paper'
                    }`
                  }
                >
                  Create Account
                </NavLink>
              </div>
            )}
          </nav>

          {/* Mobile Action Strip (< md) with 44x44px Hamburger Toggle */}
          <div className="flex items-center gap-2 md:hidden">
            <Button
              variant={isImmersiveRoute ? 'on-dark' : 'secondary'}
              size="icon"
              data-testid="mobile-menu-toggle"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-menu"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="h-11 w-11"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Smooth Mobile Hamburger Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            id="mobile-nav-menu"
            data-testid="mobile-nav-menu"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={`overflow-hidden border-t md:hidden ${
              isImmersiveRoute
                ? 'border-[#FFFCF7]/15 bg-[#121316]/96 text-[#FFFCF7]'
                : 'border-[#121316]/15 bg-[#F7F3EC] text-[#121316]'
            }`}
          >
            <div className="mx-auto max-w-7xl space-y-2.5 px-4 py-4">
              {isAuthenticated ? (
                <>
                  <div
                    className={`flex items-center justify-between gap-2 rounded-[5px] border px-3.5 py-2.5 text-sm ${
                      isImmersiveRoute
                        ? 'border-[#FFFCF7]/15 bg-[#FFFCF7]/6 text-[#FFFCF7]'
                        : 'border-[#121316]/15 bg-[#FFFCF7] text-[#121316]'
                    }`}
                  >
                    <span className="truncate font-semibold">{user?.name}</span>
                    {isAdmin && (
                      <span className="shrink-0 rounded-[4px] bg-[#0D5C63] px-2 py-0.5 text-xs font-semibold text-[#FFFCF7]">
                        Admin
                      </span>
                    )}
                  </div>

                  <NavLink to="/events" className={mobileNavLinkClass}>
                    Events
                  </NavLink>
                  <NavLink to="/bookings" className={mobileNavLinkClass}>
                    My Bookings
                  </NavLink>
                  <NavLink to="/account" className={mobileNavLinkClass}>
                    Account
                  </NavLink>
                  <NavLink to="/support" className={mobileNavLinkClass}>
                    Support
                  </NavLink>
                  {isAdmin && (
                    <NavLink to="/admin" className={mobileNavLinkClass}>
                      Admin
                    </NavLink>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    <Button
                      variant={isImmersiveRoute ? 'on-dark' : 'secondary'}
                      onClick={handleToggleSound}
                      aria-pressed={soundMuted}
                      className="h-11 w-full px-3 text-sm"
                    >
                      {soundMuted ? (
                        <>
                          <VolumeX className="h-4 w-4 text-[#555861]" aria-hidden="true" />
                          <span>Sound Off</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-4 w-4 text-[#0D5C63]" aria-hidden="true" />
                          <span>Sound On</span>
                        </>
                      )}
                    </Button>

                    <Button
                      variant={isImmersiveRoute ? 'on-dark' : 'secondary'}
                      onClick={handleLogout}
                      className="h-11 w-full px-3 text-sm"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      <span>Logout</span>
                    </Button>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <NavLink
                    to="/login"
                    className={({ isActive }) =>
                      `btn-eh h-11 w-full px-4 text-sm ${
                        isActive ? 'btn-eh-primary' : isImmersiveRoute ? 'btn-eh-on-dark' : 'btn-eh-paper'
                      }`
                    }
                  >
                    Sign In
                  </NavLink>
                  <NavLink
                    to="/register"
                    className={({ isActive }) =>
                      `btn-eh h-11 w-full px-4 text-sm ${
                        isActive ? 'btn-eh-primary' : isImmersiveRoute ? 'btn-eh-on-dark' : 'btn-eh-paper'
                      }`
                    }
                  >
                    Create Account
                  </NavLink>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
