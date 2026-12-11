import { motion, useReducedMotion } from 'framer-motion';
import { ReactNode, RefObject, useRef } from 'react';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';

interface ModalDialogProps {
  labelledBy: string;
  isLockedRef: RefObject<boolean>;
  onClose: () => void;
  maxWidthClass?: string;
  panelClassName?: string;
  children: ReactNode;
}

/**
 * Shared accessible modal overlay and animated dialog shell reused across
 * booking, cancellation, and admin modals.
 */
export function ModalDialog({
  labelledBy,
  isLockedRef,
  onClose,
  maxWidthClass = 'max-w-lg',
  panelClassName = 'p-6',
  children,
}: ModalDialogProps) {
  const prefersReducedMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useAccessibleDialog({
    dialogRef,
    isLockedRef,
    onClose,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md"
      onClick={(clickEvent) => {
        if (clickEvent.target === clickEvent.currentTarget && !isLockedRef.current) {
          onClose();
        }
      }}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className={`relative my-auto max-h-[90vh] w-full ${maxWidthClass} overflow-y-auto rounded-2xl border border-white/15 bg-[#0c0c11] text-zinc-100 shadow-2xl shadow-black/80 focus:outline-none ${panelClassName}`}
      >
        {children}
      </motion.div>
    </div>
  );
}
