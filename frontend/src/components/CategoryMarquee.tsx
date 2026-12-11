import { Pause, Play } from 'lucide-react';
import { useState } from 'react';

const MARQUEE_CATEGORIES = [
  'MUSIC',
  'SPORTS',
  'TECHNOLOGY',
  'COMEDY',
  'THEATER',
  'FOOD & DRINK',
  'ART',
  'BUSINESS',
  'CINEMA',
  'WELLNESS',
] as const;

/**
 * Compact geometric 8-pointed star separator rendered in EventHub's brand palette
 * (Warm Cream / Ink Black on Deep Teal) for razor-sharp consistency across OSes.
 */
function StarSeparator({ variant }: { variant: 'cream' | 'ink' }) {
  const fill = variant === 'cream' ? '#F7F3EC' : '#121316';
  const stroke = variant === 'cream' ? '#121316' : '#FFFCF7';
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className="h-[clamp(0.7rem,1.05vw,1.05rem)] w-[clamp(0.7rem,1.05vw,1.05rem)] shrink-0"
    >
      <path
        d="M20 2L23.4 13.6L32.7 7.3L26.4 16.6L38 20L26.4 23.4L32.7 32.7L23.4 26.4L20 38L16.6 26.4L7.3 32.7L13.6 23.4L2 20L13.6 16.6L7.3 7.3L16.6 13.6L20 2Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Compact full-width Anton typography marquee.
 * Continuously slides right-to-left in a seamless infinite loop using two identical
 * sibling groups translated from 0% to -50%, with hover pause, accessible pause/play
 * control, and prefers-reduced-motion compliance.
 */
export function CategoryMarquee() {
  const [isPaused, setIsPaused] = useState(false);

  return (
    <section
      aria-label="Event lineup marquee"
      data-testid="category-marquee"
      data-paused={isPaused ? 'true' : 'false'}
      className="category-marquee relative flex min-h-[48px] w-full items-center overflow-hidden border-y-2 border-[#121316] bg-[#0D5C63] py-2 select-none md:min-h-[58px] md:py-2.5 lg:min-h-[72px] lg:max-h-[80px] lg:py-3"
    >
      {/* Clean non-duplicated category list for screen readers */}
      <p className="sr-only">Event categories: {MARQUEE_CATEGORIES.join(', ')}</p>

      <div aria-hidden="true" className="category-marquee-viewport overflow-hidden">
        <div className="category-marquee-track">
          {[0, 1].map((groupIndex) => (
            <div
              key={groupIndex}
              className={`category-marquee-group ${groupIndex === 1 ? 'category-marquee-duplicate' : ''}`}
            >
              {MARQUEE_CATEGORIES.map((category, itemIndex) => {
                const isInkWord = itemIndex % 2 === 1;
                const starVariant = itemIndex % 2 === 0 ? 'cream' : 'ink';
                return (
                  <span
                    key={`${groupIndex}-${category}`}
                    className="inline-flex shrink-0 items-center gap-[clamp(0.5rem,1vw,0.875rem)]"
                  >
                    <span
                      className={`category-marquee-word ${
                        isInkWord ? 'text-[#121316]' : 'text-[#FFFCF7]'
                      }`}
                    >
                      {category}
                    </span>
                    <StarSeparator variant={starVariant} />
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Subtle right-edge contrast fade + visually compact Pause/Play button inside a 44x44px accessible touch target */}
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center bg-gradient-to-l from-[#0D5C63] via-[#0D5C63]/90 to-transparent pl-5 pr-0.5 sm:pr-1.5">
        <button
          type="button"
          data-testid="marquee-pause-toggle"
          aria-label={isPaused ? 'Play marquee' : 'Pause marquee'}
          aria-pressed={isPaused}
          onClick={() => setIsPaused((prev) => !prev)}
          className="group pointer-events-auto inline-flex h-11 w-11 cursor-pointer items-center justify-center focus-visible:outline-none"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border-[1.5px] border-[#121316] bg-[#FFFCF7] text-[#121316] shadow-[1.5px_1.5px_0_#000000] transition-transform duration-100 group-hover:-translate-x-px group-hover:-translate-y-px group-hover:bg-[#EFEAE0] group-hover:shadow-[2px_2px_0_#000000] group-active:translate-x-px group-active:translate-y-px group-active:shadow-[0.5px_0.5px_0_#000000] group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-[#FFFCF7]"
          >
            {isPaused ? (
              <Play className="h-2.5 w-2.5" aria-hidden="true" />
            ) : (
              <Pause className="h-2.5 w-2.5" aria-hidden="true" />
            )}
          </span>
        </button>
      </div>
    </section>
  );
}
