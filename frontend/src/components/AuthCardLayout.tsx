import { motion, useReducedMotion } from 'framer-motion';
import { ReactNode } from 'react';

export const AUTH_LABEL_CLASS =
  'block text-xs font-semibold uppercase tracking-wider text-zinc-400';

export const AUTH_INPUT_CLASS =
  'mt-1.5 block w-full rounded-xl border border-white/10 bg-[#07070a] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20';

interface AuthCardLayoutProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthCardLayout({ eyebrow, title, subtitle, children }: AuthCardLayoutProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <main className="relative flex min-h-[calc(100vh-4.5rem)] items-center justify-center overflow-hidden bg-[#050507] px-4 py-12 sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[38rem] -translate-x-1/2 rounded-full bg-orange-500/15 blur-3xl"
      />

      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-[#0c0c11]/95 p-6 shadow-2xl shadow-black/60 backdrop-blur-md sm:p-8"
      >
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-orange-400">
            {eyebrow}
          </p>
          <h1 className="font-display mt-2 text-5xl tracking-wider text-white">{title}</h1>
          <p className="mt-2 text-sm text-zinc-400">{subtitle}</p>
        </div>

        {children}
      </motion.section>
    </main>
  );
}
