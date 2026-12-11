import { useEffect, useRef, useState } from 'react';
import { INFINITE_DEPTH_LAYERS, type DepthSceneLayer } from '../utils/eventMedia';

interface InfiniteDepthBackgroundProps {
  /** Optional custom list of full-screen event layers (defaults to all 10 EventHub categories). */
  layers?: readonly DepthSceneLayer[];
  /** Controlled paused state (e.g., driven by hero or auth pause toggle). */
  isPaused?: boolean;
  /** Controlled active layer index (when synced with hero controls). */
  activeIndex?: number;
  /** Callback invoked when the forward camera advances to the next layer. */
  onActiveIndexChange?: (nextIndex: number) => void;
  /** Duration in ms for one full-screen layer to travel from mid-depth past the viewer. */
  cycleDurationMs?: number;
  /** Base dark scrim opacity over the 3D photographic layers for guaranteed text contrast. */
  scrimOpacity?: number;
  /** Optional custom scrim className. */
  scrimClassName?: string;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

/**
 * Computes depth transform & opacity for one of the 3 stacked full-bleed photographic planes
 * (slot 0 = front approaching camera, slot 1 = mid-depth behind front, slot 2 = far background).
 */
function applyLayerDepthStyle(
  el: HTMLDivElement | null,
  slot: 0 | 1 | 2,
  progress: number,
  pointerX: number,
  pointerY: number
): void {
  if (!el) return;

  const p = Math.min(Math.max(progress, 0), 1);

  let zPx: number;
  let scale: number;
  let opacity: number;
  let parallaxFactor: number;

  if (slot === 0) {
    // Front layer: smoothly approaches viewer, expands beyond viewport, dissolves seamlessly
    zPx = p * 320;
    scale = 1.05 + p * 0.17;
    opacity = p < 0.62 ? 1 : Math.max(0, 1 - (p - 0.62) / 0.38);
    parallaxFactor = 16;
  } else if (slot === 1) {
    // Next layer directly behind front: moves smoothly forward into primary viewport plane
    zPx = -250 + p * 250;
    scale = 1.0 + p * 0.05;
    opacity = 0.7 + p * 0.3;
    parallaxFactor = 9;
  } else {
    // Deepest emerging layer behind slot 1
    zPx = -560 + p * 310;
    scale = 0.96 + p * 0.04;
    opacity = p * 0.7;
    parallaxFactor = 4;
  }

  const tx = pointerX * parallaxFactor;
  const ty = pointerY * parallaxFactor;

  el.style.opacity = opacity.toFixed(3);
  el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, ${zPx.toFixed(1)}px) scale(${scale.toFixed(4)})`;
}

/**
 * Full-screen 3D infinite-depth photographic background.
 *
 * Places full-viewport event photographs one behind another in virtual 3D space
 * with continuous forward camera movement updated directly on the DOM via RAF
 * (zero 60fps React re-renders), subtle mouse-only parallax, pause control, and
 * full reduced-motion support.
 */
export function InfiniteDepthBackground({
  layers = INFINITE_DEPTH_LAYERS,
  isPaused = false,
  activeIndex: controlledIndex,
  onActiveIndexChange,
  cycleDurationMs = 6800,
  scrimOpacity = 0.52,
  scrimClassName,
}: InfiniteDepthBackgroundProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [internalIndex, setInternalIndex] = useState(0);

  const total = layers.length;
  const currentIndex =
    controlledIndex !== undefined ? ((controlledIndex % total) + total) % total : internalIndex;

  const slot0Ref = useRef<HTMLDivElement | null>(null);
  const slot1Ref = useRef<HTMLDivElement | null>(null);
  const slot2Ref = useRef<HTMLDivElement | null>(null);

  const progressRef = useRef(0);
  const currentIndexRef = useRef(currentIndex);
  const onChangeRef = useRef(onActiveIndexChange);
  const isControlledRef = useRef(controlledIndex !== undefined);

  const targetPointerRef = useRef({ x: 0, y: 0 });
  const smoothPointerRef = useRef({ x: 0, y: 0 });

  currentIndexRef.current = currentIndex;
  onChangeRef.current = onActiveIndexChange;
  isControlledRef.current = controlledIndex !== undefined;

  const isEffectivelyPaused = isPaused || prefersReducedMotion || total <= 1;

  useEffect(() => {
    progressRef.current = 0;
    const { x, y } = smoothPointerRef.current;
    applyLayerDepthStyle(slot0Ref.current, 0, 0, x, y);
    applyLayerDepthStyle(slot1Ref.current, 1, 0, x, y);
    applyLayerDepthStyle(slot2Ref.current, 2, 0, x, y);
  }, [currentIndex]);

  useEffect(() => {
    if (isEffectivelyPaused || typeof window === 'undefined') {
      targetPointerRef.current = { x: 0, y: 0 };
      smoothPointerRef.current = { x: 0, y: 0 };
      applyLayerDepthStyle(slot0Ref.current, 0, progressRef.current, 0, 0);
      applyLayerDepthStyle(slot1Ref.current, 1, progressRef.current, 0, 0);
      applyLayerDepthStyle(slot2Ref.current, 2, progressRef.current, 0, 0);
      return;
    }

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const nx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      const ny = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      targetPointerRef.current = {
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      };
    };

    const handlePointerLeave = () => {
      targetPointerRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [isEffectivelyPaused]);

  useEffect(() => {
    if (isEffectivelyPaused) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(now - lastTime, 100);
      lastTime = now;

      const sp = smoothPointerRef.current;
      const tp = targetPointerRef.current;
      sp.x += (tp.x - sp.x) * 0.07;
      sp.y += (tp.y - sp.y) * 0.07;

      const nextProgress = progressRef.current + dt / cycleDurationMs;

      if (nextProgress >= 1) {
        progressRef.current = 0;
        const nextIdx = (currentIndexRef.current + 1) % total;
        if (isControlledRef.current) {
          onChangeRef.current?.(nextIdx);
        } else {
          setInternalIndex(nextIdx);
          onChangeRef.current?.(nextIdx);
        }
      } else {
        progressRef.current = nextProgress;
      }

      applyLayerDepthStyle(slot0Ref.current, 0, progressRef.current, sp.x, sp.y);
      applyLayerDepthStyle(slot1Ref.current, 1, progressRef.current, sp.x, sp.y);
      applyLayerDepthStyle(slot2Ref.current, 2, progressRef.current, sp.x, sp.y);

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isEffectivelyPaused, cycleDurationMs, total]);

  const frontLayer = layers[currentIndex];
  const midLayer = layers[(currentIndex + 1) % total];
  const deepLayer = layers[(currentIndex + 2) % total];

  const baseScrim = Math.min(Math.max(scrimOpacity, 0.2), 0.85);
  const edgeScrim = Math.min(baseScrim + 0.22, 0.9);
  const tealTint = Math.max(baseScrim - 0.12, 0.16);

  return (
    <div
      aria-hidden="true"
      data-testid="infinite-depth-background"
      data-layer-count={total}
      data-paused={isEffectivelyPaused ? 'true' : 'false'}
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#121316]"
      style={{
        perspective: '1100px',
        perspectiveOrigin: '50% 50%',
      }}
    >
      {/* 3D Camera Stage — seamless full-bleed photographs stacked in virtual Z-depth */}
      <div
        className="relative h-full w-full"
        style={{
          transformStyle: 'preserve-3d',
        }}
      >
        <div
          ref={slot2Ref}
          data-testid={`depth-layer-${deepLayer.id}`}
          className="absolute inset-0 h-full w-full will-change-transform"
          style={{
            opacity: 0,
            transform: 'translate3d(0px, 0px, -560px) scale(0.96)',
            zIndex: 1,
          }}
        >
          <img
            src={deepLayer.imageUrl}
            alt=""
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover object-center"
          />
        </div>

        <div
          ref={slot1Ref}
          data-testid={`depth-layer-${midLayer.id}`}
          className="absolute inset-0 h-full w-full will-change-transform"
          style={{
            opacity: 0.7,
            transform: 'translate3d(0px, 0px, -250px) scale(1)',
            zIndex: 2,
          }}
        >
          <img
            src={midLayer.imageUrl}
            alt=""
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover object-center"
          />
        </div>

        <div
          ref={slot0Ref}
          data-testid={`depth-layer-${frontLayer.id}`}
          className="absolute inset-0 h-full w-full will-change-transform"
          style={{
            opacity: 1,
            transform: 'translate3d(0px, 0px, 0px) scale(1.05)',
            zIndex: 3,
          }}
        >
          <img
            src={frontLayer.imageUrl}
            alt=""
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover object-center"
          />
        </div>
      </div>

      {/* Atmospheric contrast scrim for crisp readability of stationary foreground UI */}
      <div
        className={scrimClassName ?? 'absolute inset-0 z-10'}
        style={
          scrimClassName
            ? undefined
            : {
                background: `linear-gradient(115deg, rgba(18, 19, 22, ${edgeScrim.toFixed(2)}) 0%, rgba(18, 19, 22, ${baseScrim.toFixed(2)}) 52%, rgba(13, 92, 99, ${tealTint.toFixed(2)}) 100%)`,
              }
        }
      />
    </div>
  );
}
