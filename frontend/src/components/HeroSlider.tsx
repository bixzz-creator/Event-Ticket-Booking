import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowDownRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { KeyboardEvent, useState } from 'react';
import { INFINITE_DEPTH_LAYERS } from '../utils/eventMedia';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { InfiniteDepthBackground } from './InfiniteDepthBackground';

interface HeroSliderProps {
  onExploreClick?: () => void;
}

export function HeroSlider({ onExploreClick }: HeroSliderProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slideCount = INFINITE_DEPTH_LAYERS.length;
  const currentScene = INFINITE_DEPTH_LAYERS[activeIndex];

  function goToNext() {
    setActiveIndex((prev) => (prev + 1) % slideCount);
  }

  function goToPrev() {
    setActiveIndex((prev) => (prev - 1 + slideCount) % slideCount);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goToNext();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goToPrev();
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
      className="relative -mt-14 min-h-[600px] w-full overflow-hidden bg-[#121316] pt-14 text-[#FFFCF7] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FFFCF7] sm:min-h-[640px] lg:min-h-[680px]"
    >
      {/* Full-Screen 3D Infinite-Depth Photographic Background across all 10 categories */}
      <InfiniteDepthBackground
        activeIndex={activeIndex}
        onActiveIndexChange={setActiveIndex}
        isPaused={isPaused}
        scrimOpacity={0.5}
      />

      {/* Foreground Hero Layout */}
      <div className="relative z-20 mx-auto flex min-h-[544px] max-w-7xl flex-col justify-between px-4 py-8 sm:min-h-[584px] sm:px-6 sm:py-10 lg:min-h-[624px] lg:px-8 lg:py-12">
        {/* Top Metadata Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#FFFCF7]/18 pb-4">
          <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#FFFCF7]">
            <span className="h-2 w-2 rounded-full bg-[#68C6CE]" />
            <span className="tabular-nums text-[#FFFCF7]/75">
              {String(activeIndex + 1).padStart(2, '0')} / {String(slideCount).padStart(2, '0')}
            </span>
            <span className="text-[#FFFCF7]/40">&middot;</span>
            <span>{currentScene.label}</span>
          </span>

          <span className="hidden text-xs font-medium text-[#FFFCF7]/75 sm:inline">
            {isPaused || prefersReducedMotion ? 'Motion paused' : 'Live event environments'}
          </span>
        </div>

        {/* Center Hero Headline (Anton + Solid Deep Teal Rectangular Highlight) */}
        <div className="my-auto grid grid-cols-1 items-end gap-8 py-8 lg:grid-cols-[1.35fr_0.65fr]">
          <div>
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
            >
              <DisplayHeading
                as="p"
                size="hero"
                tone="light"
                highlight="LIVE."
                breakBeforeHighlight
                data-testid="hero-headline"
              >
                LIFE HAPPENS
              </DisplayHeading>
            </motion.div>

            <div className="mt-6 min-h-[88px] sm:min-h-[96px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentScene.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: 'easeOut' }}
                >
                  <h2 className="font-sans text-xl font-bold tracking-[-0.01em] text-[#FFFCF7] sm:text-2xl">
                    {currentScene.headline}
                  </h2>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#F7F3EC]/85 sm:text-base">
                    {currentScene.subtitle}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {onExploreClick && (
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  data-testid="hero-primary-cta"
                  onClick={onExploreClick}
                >
                  <span>Explore Live Events</span>
                  <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>

          {/* Right Ambient Scene Card (Desktop) */}
          <div className="hidden lg:flex lg:flex-col lg:items-end lg:justify-end">
            <div className="rounded-lg border-[1.5px] border-[#FFFCF7]/25 bg-[#121316]/68 px-5 py-4 backdrop-blur-md">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#68C6CE]">
                Now featured
              </p>
              <p className="heading-card mt-1.5 text-2xl text-[#FFFCF7]">
                {currentScene.label}
              </p>
              <p className="mt-1 text-xs text-[#F7F3EC]/75">
                10 curated live event categories
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Interactive Controls & 10 Category Indicators */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#FFFCF7]/18 pt-4">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Featured event slides"
          >
            {INFINITE_DEPTH_LAYERS.map((scene, index) => {
              const isActive = index === activeIndex;
              return (
                <button
                  key={scene.id}
                  type="button"
                  aria-label={
                    index < 9 ? `Go to slide ${index + 1}` : `Go to final slide (${scene.category})`
                  }
                  aria-current={isActive ? 'true' : undefined}
                  title={scene.label}
                  onClick={() => setActiveIndex(index)}
                  className={`h-2 rounded-[2px] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFCF7] cursor-pointer ${
                    isActive
                      ? 'w-9 bg-[#0D5C63] ring-1 ring-[#FFFCF7]/75'
                      : 'w-3.5 bg-[#FFFCF7]/35 hover:bg-[#FFFCF7]/65'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="on-dark"
              size="icon"
              aria-label={isPaused ? 'Play slides' : 'Pause slides'}
              aria-pressed={isPaused}
              onClick={() => setIsPaused((prev) => !prev)}
              className="h-11 w-11"
            >
              {isPaused ? (
                <Play className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Pause className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>

            <Button
              variant="on-dark"
              size="icon"
              aria-label="Previous slide"
              onClick={goToPrev}
              className="h-11 w-11"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </Button>

            <Button
              variant="on-dark"
              size="icon"
              aria-label="Next slide"
              onClick={goToNext}
              className="h-11 w-11"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
