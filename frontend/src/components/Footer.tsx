import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';
import { DisplayHeading } from './DisplayHeading';

export function Footer() {
  return (
    <footer className="bg-[#121316] text-[#F7F3EC]">
      <div className="h-1 w-full bg-[#0D5C63]" aria-hidden="true" />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-[1.5fr_1fr]">
          <div>
            <BrandLogo inverted />
            <DisplayHeading
              as="p"
              size="section"
              tone="light"
              highlight="LIVE."
              className="mt-4 text-3xl sm:text-4xl"
            >
              LIFE HAPPENS
            </DisplayHeading>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#F7F3EC]/70">
              Discover concerts, theater, comedy, sports, and cultural gatherings with transparent
              pricing and live seat availability.
            </p>
          </div>

          <div className="md:justify-self-end">
            <p className="text-sm font-semibold text-[#FFFCF7]">Explore</p>
            <ul className="mt-3.5 space-y-2.5 text-sm">
              <li>
                <Link
                  to="/events"
                  className="text-[#F7F3EC]/75 transition-colors hover:text-[#FFFCF7] focus:outline-none focus-visible:underline"
                >
                  Live Lineup
                </Link>
              </li>
              <li>
                <Link
                  to="/bookings"
                  className="text-[#F7F3EC]/75 transition-colors hover:text-[#FFFCF7] focus:outline-none focus-visible:underline"
                >
                  Ticket Wallet
                </Link>
              </li>
              <li>
                <Link
                  to="/support"
                  className="text-[#F7F3EC]/75 transition-colors hover:text-[#FFFCF7] focus:outline-none focus-visible:underline"
                >
                  Help &amp; Support
                </Link>
              </li>
              <li>
                <Link
                  to="/login"
                  className="text-[#F7F3EC]/75 transition-colors hover:text-[#FFFCF7] focus:outline-none focus-visible:underline"
                >
                  Account Login
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-[#F7F3EC]/12 pt-6 text-xs text-[#F7F3EC]/55 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} EventHub. All rights reserved.</p>
          <p>Verified seat availability &middot; Instant booking confirmation</p>
        </div>
      </div>
    </footer>
  );
}
