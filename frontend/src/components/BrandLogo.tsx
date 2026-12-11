import { Ticket } from 'lucide-react';

export function BrandLogo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 text-black shadow-lg shadow-orange-500/25">
        <Ticket className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="font-display text-3xl tracking-wider text-white">EVENTHUB</span>
    </span>
  );
}
