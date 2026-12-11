import { ReactNode } from 'react';

type HeadingElement = 'h1' | 'h2' | 'h3' | 'p';
type HeadingSize = 'hero' | 'auth' | 'page' | 'section' | 'card' | 'modal';
type HeadingTone = 'dark' | 'light';

interface DisplayHeadingProps {
  as?: HeadingElement;
  id?: string;
  size?: HeadingSize;
  tone?: HeadingTone;
  highlight?: string;
  breakBeforeHighlight?: boolean;
  className?: string;
  'data-testid'?: string;
  children?: ReactNode;
}

const SIZE_CLASSES: Record<HeadingSize, string> = {
  hero: 'hero-headline-display',
  auth: 'auth-headline-display',
  page: 'heading-section text-4xl sm:text-5xl',
  section: 'heading-section text-2xl sm:text-3xl',
  card: 'heading-card text-[1.45rem]',
  modal: 'heading-modal text-2xl sm:text-3xl',
};

const TONE_CLASSES: Record<HeadingTone, string> = {
  dark: 'text-[#121316]',
  light: 'text-[#FFFCF7]',
};

/**
 * Reusable condensed uppercase display heading built from the approved
 * "UPCOMING [EVENTS]" reference: Anton 400 + Ink Black / Paper White text
 * paired with an optional sharp-cornered solid Deep Teal rectangular highlight.
 */
export function DisplayHeading({
  as: Component = 'h2',
  id,
  size = 'section',
  tone = 'dark',
  highlight,
  breakBeforeHighlight = false,
  className = '',
  'data-testid': dataTestId,
  children,
}: DisplayHeadingProps) {
  return (
    <Component
      id={id}
      data-testid={dataTestId}
      className={`${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
      {highlight ? (
        <>
          {children ? (breakBeforeHighlight ? <br /> : ' ') : null}
          <span className="headline-highlight-teal">{highlight}</span>
        </>
      ) : null}
    </Component>
  );
}
