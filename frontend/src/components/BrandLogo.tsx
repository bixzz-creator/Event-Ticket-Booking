interface BrandLogoProps {
  inverted?: boolean;
  size?: 'sm' | 'md';
}

/**
 * Original minimal EventHub brand mark:
 * Combines a clean notched ticket silhouette with a live-event energy pulse
 * and a refined `EventHub` wordmark in EventHub's Deep Teal & Ink palette.
 */
export function BrandLogo({ inverted = false, size = 'md' }: BrandLogoProps) {
  const iconBoxClass = size === 'sm' ? 'h-8 w-8 rounded-[5px]' : 'h-9 w-9 rounded-[5px]';
  const svgClass = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  const wordmarkClass = size === 'sm' ? 'text-lg' : 'text-[1.35rem]';
  const pulseColor = inverted ? '#68C6CE' : '#0D5C63';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        aria-hidden="true"
        className={`relative inline-flex shrink-0 items-center justify-center transition-transform duration-200 group-hover:scale-[1.03] ${iconBoxClass} ${
          inverted
            ? 'bg-[#0D5C63] text-[#FFFCF7] ring-1 ring-[#FFFCF7]/25'
            : 'bg-[#121316] text-[#FFFCF7] shadow-[2px_2px_0_#0D5C63]'
        }`}
      >
        <svg viewBox="0 0 32 32" className={svgClass} fill="none">
          <path
            d="M4.5 10.5A2 2 0 0 1 6.5 8.5h19a2 2 0 0 1 2 2v3a2.5 2.5 0 0 0 0 5v3a2 2 0 0 1-2 2h-19a2 2 0 0 1-2-2v-3a2.5 2.5 0 0 0 0-5v-3Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M19.5 9.2v13.6"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.6"
            strokeDasharray="2 2.2"
          />
          <path
            d="M8.5 16h2.2l1.4-3.6 2 7.2 1.5-3.6h1.2"
            stroke={inverted ? '#FFFCF7' : '#68C6CE'}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="23.5" cy="16" r="1.75" fill={pulseColor} />
        </svg>
      </span>

      <span
        className={`font-sans leading-none font-bold tracking-[-0.04em] ${wordmarkClass} ${
          inverted ? 'text-[#FFFCF7]' : 'text-[#121316]'
        }`}
      >
        Event<span className={inverted ? 'text-[#68C6CE]' : 'text-[#0D5C63]'}>Hub</span>
      </span>
    </span>
  );
}
