import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { KeyboardEvent, useCallback, useEffect, useState } from 'react';
import { HERO_SLIDES } from '../utils/eventMedia';
import { EventImage } from './EventImage';

const SLIDE_INTERVAL_MS = 6500;

interface HeroSliderProps {
  onExploreClick?: () => void;
}

export function HeroSlider({ onExploreClick }: HeroSliderProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slideCount = HERO_SLIDES.length;
  const currentSlide = HERO_SLIDES[activeIndex];

  const goToNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % slideCount);
  }, [slideCount]);

  const goToPrevious = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + slideCount) % slideCount);
  }, [slideCount]);

  useEffect(() => {
    if (isPaused || prefersReducedMotion) {
      return;
    }

    const timer = window.setTimeout(goToNext, SLIDE_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, isPaused, prefersReducedMotion, goToNext]);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToNext();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToPrevious();
    }
  }

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured events slider"
      aria-live={isPaused ? 'polite' : 'off'}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="relative w-full overflow-hidden border-b border-white/10 bg-black focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
    >
      <div className="relative h-[480px] sm:h-[540px] lg:h-[600px] w-full">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            <EventImage
              src={currentSlide.imageUrl}
              alt={currentSlide.title}
              fallbackGradient={currentSlide.fallbackGradient}
              eager
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050507] via-[#050507]/65 to-black/35" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#050507]/90 via-[#050507]/45 to-transparent" />
          </motion.div>
        </AnimatePresence>

        <div className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-end px-4 pb-16 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${currentSlide.id}-content`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="max-w-2xl"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-orange-500/40 bg-orange-500/15 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.2em] text-orange-300 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
                {currentSlide.eyebrow}
              </span>

              <h2 className="font-display mt-4 text-5xl leading-[0.95] text-white sm:text-6xl lg:text-7xl drop-shadow">
                {currentSlide.title}
              </h2>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
                {currentSlide.subtitle}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onExploreClick}
                  className="inline-flex items-center justify-center rounded-xl bg-orange-500 px-6 py-3 text-sm font-bold text-black shadow-lg shadow-orange-500/25 transition-all hover:bg-orange-400 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black cursor-pointer"
                >
                  {currentSlide.ctaLabel}
                </button>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
            <div className="flex items-center gap-2.5" role="group" aria-label="Slide indicators">
              {HERO_SLIDES.map((slide, index) => {
                const isActive = index === activeIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    aria-label={`Go to slide ${index + 1}`}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => setActiveIndex(index)}
                    className={`group relative h-2 overflow-hidden rounded-full transition-all cursor-pointer ${
                      isActive ? 'w-12 bg-white/25' : 'w-6 bg-white/20 hover:bg-white/40'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        key={`${slide.id}-${isPaused ? 'paused' : 'playing'}`}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{
                          duration: isPaused || prefersReducedMotion ? 0 : SLIDE_INTERVAL_MS / 1000,
                          ease: 'linear',
                        }}
                        style={{ transformOrigin: 'left' }}
                        className="absolute inset-0 rounded-full bg-orange-500"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={isPaused ? 'Play slides' : 'Pause slides'}
                aria-pressed={isPaused}
                onClick={() => setIsPaused((prev) => !prev)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-zinc-200 backdrop-blur-sm transition-colors hover:border-orange-500/60 hover:text-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 cursor-pointer"
              >
                {isPaused ? (
                  <Play className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                aria-label="Previous slide"
                onClick={goToPrevious}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-zinc-200 backdrop-blur-sm transition-colors hover:border-orange-500/60 hover:text-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                aria-label="Next slide"
                onClick={goToNext}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-zinc-200 backdrop-blur-sm transition-colors hover:border-orange-500/60 hover:text-orange-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
