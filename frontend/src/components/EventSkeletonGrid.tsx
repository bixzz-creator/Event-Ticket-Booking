export function EventSkeletonGrid() {
  return (
    <section aria-live="polite">
      <div
        role="status"
        className="mb-6 flex items-center gap-3 text-sm font-medium text-zinc-400"
      >
        <span className="h-2.5 w-2.5 rounded-full bg-orange-500 animate-pulse" />
        <span>Loading events...</span>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d12] animate-pulse"
          >
            <div className="h-52 w-full bg-zinc-900" />
            <div className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <div className="h-5 w-24 rounded-full bg-zinc-800" />
                <div className="h-4 w-20 rounded bg-zinc-800" />
              </div>
              <div className="h-7 w-3/4 rounded bg-zinc-800" />
              <div className="space-y-2">
                <div className="h-4 w-2/3 rounded bg-zinc-800/80" />
                <div className="h-4 w-1/2 rounded bg-zinc-800/80" />
              </div>
              <div className="flex items-center justify-between border-t border-white/10 pt-4">
                <div className="h-6 w-20 rounded bg-zinc-800" />
                <div className="h-10 w-32 rounded-xl bg-zinc-800" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
