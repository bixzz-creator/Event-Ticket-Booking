import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { INFINITE_DEPTH_LAYERS } from '../utils/eventMedia';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';
import { InfiniteDepthBackground } from './InfiniteDepthBackground';

export const AUTH_LABEL_CLASS = 'mb-1 block text-xs font-semibold text-[#121316]/80';

export const AUTH_INPUT_CLASS =
  'h-10 block w-full rounded-[5px] border-[1.5px] border-[#121316]/30 bg-[#F7F3EC]/70 px-3.5 text-sm text-[#121316] placeholder:text-[#555861]/70 transition-colors focus:border-[#0D5C63] focus:bg-[#FFFCF7] focus:outline-none focus:ring-2 focus:ring-[#0D5C63]/15';

interface AuthCardLayoutProps {
  variant?: 'login' | 'register';
  eyebrow: string;
  titlePrefix: string;
  titleHighlight: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthCardLayout({
  variant = 'login',
  eyebrow,
  titlePrefix,
  titleHighlight,
  subtitle,
  children,
}: AuthCardLayoutProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(variant === 'login' ? 0 : 2);
  const [isPaused, setIsPaused] = useState(false);

  const currentScene = INFINITE_DEPTH_LAYERS[activeIndex];

  return (
    <main className="relative -mt-14 min-h-[100svh] w-full overflow-hidden bg-[#121316] pt-14">
      {/* Full-Viewport 3D Infinite-Depth Event Background flowing seamlessly behind the translucent navbar */}
      <InfiniteDepthBackground
        activeIndex={activeIndex}
        onActiveIndexChange={setActiveIndex}
        isPaused={isPaused}
        scrimOpacity={0.56}
      />

      {/* Vertically Centered Split-Screen Foreground — fits comfortably in desktop viewports without scrolling */}
      <div className="relative z-20 mx-auto grid min-h-[calc(100svh-3.5rem)] max-w-7xl grid-cols-1 items-center gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[1.12fr_0.88fr] lg:gap-12 lg:px-8 lg:py-8">
        {/* Left Heavy Condensed Hero Typography & Synchronized Scene Metadata */}
        <div className="flex flex-col justify-center space-y-5 text-[#FFFCF7]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-[5px] border border-[#FFFCF7]/25 bg-[#121316]/65 px-3 py-1 text-xs font-semibold text-[#FFFCF7] backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-[#68C6CE]" />
              <span className="tabular-nums text-[#FFFCF7]/75">
                {String(activeIndex + 1).padStart(2, '0')} /{' '}
                {String(INFINITE_DEPTH_LAYERS.length).padStart(2, '0')}
              </span>
              <span className="text-[#FFFCF7]/40">&middot;</span>
              <span>{currentScene.label}</span>
            </span>
          </div>

          <DisplayHeading
            as="p"
            size="auth"
            tone="light"
            highlight="LIVE."
            breakBeforeHighlight
          >
            LIFE HAPPENS
          </DisplayHeading>

          <div className="min-h-[76px] max-w-xl">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentScene.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
              >
                <p className="font-sans text-xl font-bold tracking-[-0.01em] text-[#FFFCF7] sm:text-2xl">
                  {currentScene.headline}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[#F7F3EC]/85 sm:text-base">
                  {currentScene.subtitle}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="on-dark"
              size="sm"
              aria-label={isPaused ? 'Play background animation' : 'Pause background animation'}
              aria-pressed={isPaused}
              onClick={() => setIsPaused((prev) => !prev)}
            >
              {isPaused ? (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Play Background</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause Background</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Right Stationary Neo-Brutalist Auth Form Card */}
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: 'easeOut' }}
          className="mx-auto w-full max-w-md rounded-lg border-[1.5px] border-[#121316] bg-[#FFFCF7] p-6 text-[#121316] shadow-[6px_6px_0_#000000] sm:p-7 lg:ml-auto lg:mr-0"
        >
          <p className="text-xs font-semibold text-[#0D5C63]">{eyebrow}</p>
          <DisplayHeading
            as="h1"
            size="section"
            tone="dark"
            highlight={titleHighlight}
            className="mt-1.5 text-4xl sm:text-[2.55rem]"
          >
            {titlePrefix}
          </DisplayHeading>
          <p className="mt-2 text-sm text-[#555861]">{subtitle}</p>

          {children}
        </motion.section>
      </div>
    </main>
  );
}
