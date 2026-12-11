export function BookingsPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-white/10 bg-[#0c0c11] p-6 shadow-xl sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">
          Your Tickets
        </p>
        <h1 className="font-display mt-1 text-4xl tracking-wider text-white sm:text-5xl">
          My Bookings
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          View your confirmed and cancelled ticket reservations.
        </p>
      </div>
    </main>
  );
}
