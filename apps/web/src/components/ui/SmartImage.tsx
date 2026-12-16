import { Utensils } from 'lucide-react';
import { useState, type ImgHTMLAttributes, type ReactNode } from 'react';

interface SmartImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  alt: string;
  fallbackIcon?: ReactNode;
}

/**
 * <img> with a graceful placeholder: if the asset is missing (404) or fails to
 * decode, renders a tint gradient tile with an icon instead of a broken image.
 */
export function SmartImage({ className = '', alt, fallbackIcon, src, ...rest }: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-gradient-to-br from-tint to-forest/10 text-forest-deep/40 ${className}`}
      >
        {fallbackIcon ?? <Utensils className="h-8 w-8" aria-hidden />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
      {...rest}
    />
  );
}
