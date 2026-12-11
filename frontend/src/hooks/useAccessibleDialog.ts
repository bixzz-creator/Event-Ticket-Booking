import { RefObject, useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface UseAccessibleDialogOptions {
  dialogRef: RefObject<HTMLElement | null>;
  isLockedRef: RefObject<boolean>;
  onClose: () => void;
}

/**
 * Manages WAI-ARIA dialog accessibility:
 * - Captures previously focused element and restores focus on unmount
 * - Locks body scroll while mounted and restores previous overflow
 * - Moves initial keyboard focus into the dialog container
 * - Traps Tab / Shift+Tab within enabled focusable descendants
 * - Closes on Escape unless `isLockedRef.current` is true (e.g. while submitting)
 */
export function useAccessibleDialog({
  dialogRef,
  isLockedRef,
  onClose,
}: UseAccessibleDialogOptions): void {
  const previousFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    dialogRef.current?.focus();

    function handleKeyDown(keyboardEvent: KeyboardEvent) {
      if (keyboardEvent.key === 'Escape') {
        if (!isLockedRef.current) {
          keyboardEvent.preventDefault();
          onClose();
        }
        return;
      }

      if (keyboardEvent.key !== 'Tab' || !dialogRef.current) {
        return;
      }

      const focusableElements = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );

      if (focusableElements.length === 0) {
        keyboardEvent.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (keyboardEvent.shiftKey) {
        if (activeElement === firstElement || activeElement === dialogRef.current) {
          keyboardEvent.preventDefault();
          lastElement.focus();
        }
      } else if (activeElement === lastElement) {
        keyboardEvent.preventDefault();
        firstElement.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocusedRef.current?.isConnected) {
        previousFocusedRef.current.focus();
      }
    };
  }, [dialogRef, isLockedRef, onClose]);
}
