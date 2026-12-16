import { Star } from 'lucide-react';

interface RatingStarsProps {
  value: number;
  max?: number;
  size?: 'sm' | 'md' | 'lg';
  onChange?: (value: number) => void;
  readOnly?: boolean;
  ariaLabel?: string;
}

const sizeMap = { sm: 'h-3.5 w-3.5', md: 'h-5 w-5', lg: 'h-6 w-6' } as const;

export function RatingStars({
  value,
  max = 5,
  size = 'md',
  onChange,
  readOnly = true,
  ariaLabel = 'Rating',
}: RatingStarsProps) {
  const interactive = !readOnly && typeof onChange === 'function';

  return (
    <div className="flex items-center gap-0.5" role={interactive ? 'radiogroup' : 'img'} aria-label={`${ariaLabel}: ${value} out of ${max}`}>
      {Array.from({ length: max }, (_, i) => {
        const starValue = i + 1;
        const filled = starValue <= Math.round(value);
        const star = (
          <Star
            aria-hidden
            className={`${sizeMap[size]} transition-colors duration-150 ${
              filled ? 'fill-accent-green text-accent-green' : 'fill-transparent text-forest/20'
            } ${interactive ? 'cursor-pointer hover:fill-accent-green hover:text-accent-green' : ''}`}
          />
        );

        return interactive ? (
          <button
            key={starValue}
            type="button"
            role="radio"
            aria-checked={starValue === Math.round(value)}
            aria-label={`${starValue} star${starValue > 1 ? 's' : ''}`}
            onClick={() => onChange!(starValue)}
            className="cursor-pointer bg-transparent p-0.5"
          >
            {star}
          </button>
        ) : (
          <span key={starValue}>{star}</span>
        );
      })}
    </div>
  );
}
