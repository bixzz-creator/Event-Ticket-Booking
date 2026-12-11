import { Sparkles } from 'lucide-react';
import { useState } from 'react';

interface EventImageProps {
  src: string;
  alt: string;
  fallbackGradient: string;
  className?: string;
  eager?: boolean;
}

export function EventImage({
  src,
  alt,
  fallbackGradient,
  className = '',
  eager = false,
}: EventImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasError = failedSrc === src;

  if (hasError) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative flex items-center justify-center bg-gradient-to-br ${fallbackGradient} ${className}`}
      >
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 25% 25%, rgba(249,115,22,0.45) 0%, transparent 55%)',
          }}
        />
        <Sparkles className="h-10 w-10 text-orange-400/60" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}
