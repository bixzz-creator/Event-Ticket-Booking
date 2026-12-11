export function BookingSkeletonList() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-5"
      data-testid="bookings-loading-skeleton"
    >
      <div className="flex items-center gap-2.5 text-sm font-medium text-[#0D5C63]">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#0D5C63]" />
        <span>Loading bookings...</span>
      </div>

      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="animate-pulse overflow-hidden rounded-lg border-[1.5px] border-[#121316]/20 bg-[#FFFCF7] p-6 shadow-[4px_4px_0_rgba(18,19,22,0.12)]"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-3">
              <div className="h-5 w-28 rounded-[5px] bg-[#EDE6DA]" />
              <div className="h-6 w-64 rounded-[5px] bg-[#EDE6DA]" />
              <div className="h-4 w-48 rounded-[5px] bg-[#F1EBE0]" />
            </div>
            <div className="h-10 w-36 rounded-[5px] bg-[#EDE6DA]" />
          </div>
        </div>
      ))}
    </div>
  );
}
