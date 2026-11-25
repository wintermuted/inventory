import { useState, type ReactNode } from 'react';

export interface PreviewImageProps {
  src: string | null;
  alt: string;
  fallbackLabel: string;
  fallback: ReactNode;
  className?: string;
  fallbackClassName?: string;
  loading?: 'lazy' | 'eager';
}

export function PreviewImage({
  src,
  alt,
  fallbackLabel,
  fallback,
  className,
  fallbackClassName,
  loading = 'lazy',
}: PreviewImageProps) {
  return (
    <ImageSource
      key={src}
      src={src}
      alt={alt}
      fallbackLabel={fallbackLabel}
      fallback={fallback}
      className={className}
      fallbackClassName={fallbackClassName}
      loading={loading}
    />
  );
}

function ImageSource({
  src,
  alt,
  fallbackLabel,
  fallback,
  className,
  fallbackClassName,
  loading,
}: PreviewImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div aria-label={fallbackLabel} className={fallbackClassName} role="img">
        {fallback}
      </div>
    );
  }

  return (
    <img
      alt={alt}
      className={className}
      loading={loading}
      src={src}
      onError={() => setFailed(true)}
    />
  );
}
