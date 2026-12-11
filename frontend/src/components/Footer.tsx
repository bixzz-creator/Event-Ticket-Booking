import { Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-white/10 bg-[#07070a] text-zinc-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 text-black shadow-lg shadow-orange-500/20">
                <Ticket className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="font-display text-3xl tracking-wider text-white">EVENTHUB</span>
            </div>
            <p className="mt-3 max-w-md text-sm text-zinc-400">
              Curated concerts, summits, stadium finals, and live culture — instant seat confirmation with zero friction.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm">
            <Link to="/events" className="transition-colors hover:text-orange-400">
              Live Lineup
            </Link>
            <Link to="/bookings" className="transition-colors hover:text-orange-400">
              Ticket Wallet
            </Link>
            <Link to="/login" className="transition-colors hover:text-orange-400">
              Account Access
            </Link>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} EventHub Entertainment. All rights reserved.</p>
          <p>Built with verified seating and real-time availability.</p>
        </div>
      </div>
    </footer>
  );
}
