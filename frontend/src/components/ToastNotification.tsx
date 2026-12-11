import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, X } from 'lucide-react';
import { useEffect } from 'react';

interface ToastNotificationProps {
  message: string | null;
  onDismiss: () => void;
  durationMs?: number;
}

/**
 * Compact, dismissible animated toast matching EventHub's neo-brutalist design language.
 * Automatically dismisses after `durationMs` and cleans up its timer on unmount.
 */
export function ToastNotification({
  message,
  onDismiss,
  durationMs = 4500,
}: ToastNotificationProps) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!message) {
      return;
    }
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs, onDismiss]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-18 z-50 flex w-[calc(100vw-2rem)] max-w-sm justify-end sm:right-6"
    >
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            role="status"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="pointer-events-auto flex w-full items-center justify-between gap-3 rounded-lg border-[1.5px] border-[#121316] bg-[#FFFCF7] px-4 py-3 text-sm font-medium text-[#121316] shadow-[4px_4px_0_#121316]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-[#0D5C63] text-[#FFFCF7]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="truncate">{message}</span>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] text-[#555861] transition-colors hover:bg-[#121316]/8 hover:text-[#121316] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C63] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
