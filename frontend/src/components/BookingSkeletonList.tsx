export function BookingSkeletonList() {
  return (
    <section aria-live="polite">
      <div
        role="status"
        className="mb-6 flex items-center gap-3 text-sm font-medium text-zinc-400"
      >
        <span className="h-2.5 w-2.5 rounded-full bg-orange-500 animate-pulse" />
        <span>Loading bookings...</span>
      </div>

      <div className="space-y-5">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="grid grid-cols-1 overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d12] animate-pulse md:grid-cols-[220px_1fr_240px]"
          >
            <div className="h-40 bg-zinc-900 md:h-auto" />
            <div className="space-y-4 p-6">
              <div className="flex items-center gap-3">
                <div className="h-6 w-24 rounded-full bg-zinc-800" />
                <div className="h-5 w-24 rounded bg-zinc-800" />
              </div>
              <div className="h-8 w-2/3 rounded bg-zinc-800" />
              <div className="grid grid-cols-2 gap-3">
                <div className="h-4 w-3/4 rounded bg-zinc-800/80" />
                <div className="h-4 w-2/3 rounded bg-zinc-800/80" />
              </div>
            </div>
            <div className="flex flex-col justify-between border-t border-dashed border-white/10 p-6 md:border-l md:border-t-0">
              <div className="space-y-2">
                <div className="h-4 w-20 rounded bg-zinc-800" />
                <div className="h-7 w-28 rounded bg-zinc-800" />
              </div>
              <div className="mt-4 h-10 w-full rounded-xl bg-zinc-800" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
