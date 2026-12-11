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
 * Shared accessible modal overlay and neo-brutalist dialog shell.
 * Responsive across narrow portrait phones, mobile landscape, tablets, and desktops
 * with contained vertical scrolling so dialogs never clip off-screen.
 */
export function ModalDialog({
  labelledBy,
  isLockedRef,
  onClose,
  maxWidthClass = 'max-w-lg',
  panelClassName = 'p-4 sm:p-6',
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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-[#121316]/72 p-3 backdrop-blur-xs sm:p-4"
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
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className={`relative my-auto max-h-[calc(100dvh-1.5rem)] w-full ${maxWidthClass} overflow-y-auto overscroll-contain rounded-lg border-[1.5px] border-[#121316] bg-[#FFFCF7] text-[#121316] shadow-[6px_6px_0_#000000] focus:outline-none sm:max-h-[90dvh] ${panelClassName}`}
      >
        {children}
      </motion.div>
    </div>
  );
}
