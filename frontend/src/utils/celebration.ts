import confetti from 'canvas-confetti';

const EDITORIAL_CONFETTI_COLORS = ['#0D5C63', '#68C6CE', '#121316', '#FFFCF7', '#F7F3EC'];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function safeFire(options: confetti.Options): void {
  // Skip real canvas-confetti animation in jsdom (no 2D canvas), while still allowing mocked spies in tests
  const isMocked = typeof (confetti as unknown as { mock?: unknown }).mock !== 'undefined';
  if (
    !isMocked &&
    typeof navigator !== 'undefined' &&
    /jsdom/i.test(navigator.userAgent)
  ) {
    return;
  }

  try {
    void confetti({
      ...options,
      disableForReducedMotion: true,
      zIndex: 60,
    });
  } catch {
    // Gracefully ignore canvas errors in non-visual environments
  }
}

/**
 * Triggers a dual-sided full-screen confetti celebration bursting from both edges
 * of the viewport using EventHub's editorial color palette.
 * Returns a cleanup function that cancels pending timers and resets particles.
 */
export function launchBookingConfetti(): () => void {
  if (prefersReducedMotion()) {
    return () => {};
  }

  const fireDualBurst = (particleCount: number, spread: number) => {
    safeFire({
      particleCount,
      angle: 60,
      spread,
      startVelocity: 48,
      origin: { x: 0.04, y: 0.65 },
      colors: EDITORIAL_CONFETTI_COLORS,
    });

    safeFire({
      particleCount,
      angle: 120,
      spread,
      startVelocity: 48,
      origin: { x: 0.96, y: 0.65 },
      colors: EDITORIAL_CONFETTI_COLORS,
    });
  };

  fireDualBurst(48, 62);

  const followUpTimer = window.setTimeout(() => {
    fireDualBurst(32, 74);
  }, 220);

  return () => {
    window.clearTimeout(followUpTimer);
    try {
      confetti.reset();
    } catch {
      // Ignore cleanup errors in headless environments
    }
  };
}
