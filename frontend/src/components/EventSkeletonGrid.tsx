export function EventSkeletonGrid() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-6"
      data-testid="events-loading-skeleton"
    >
      <div className="flex items-center gap-2.5 text-sm font-medium text-[#0D5C63]">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#0D5C63]" />
        <span>Loading events...</span>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((item) => (
          <div
            key={item}
            className="animate-pulse overflow-hidden rounded-lg border-[1.5px] border-[#121316]/20 bg-[#FFFCF7] shadow-[4px_4px_0_rgba(18,19,22,0.12)]"
          >
            <div className="h-52 w-full bg-[#EDE6DA]" />
            <div className="space-y-3 p-5">
              <div className="h-6 w-3/4 rounded-[5px] bg-[#EDE6DA]" />
              <div className="h-4 w-2/3 rounded-[5px] bg-[#F1EBE0]" />
              <div className="h-4 w-1/2 rounded-[5px] bg-[#F1EBE0]" />
              <div className="mt-4 flex items-center justify-between border-t border-[#121316]/10 pt-4">
                <div className="h-7 w-20 rounded-[5px] bg-[#EDE6DA]" />
                <div className="h-11 w-32 rounded-[5px] bg-[#EDE6DA]" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
