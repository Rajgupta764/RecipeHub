import { Search, X } from 'lucide-react';
import { forwardRef, type InputHTMLAttributes } from 'react';

export interface SearchBarProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: 'sm' | 'lg';
  onClear?: () => void;
}

export const SearchBar = forwardRef<HTMLInputElement, SearchBarProps>(function SearchBar(
  { size = 'lg', onClear, className = '', value, ...rest },
  ref,
) {
  const isLarge = size === 'lg';
  return (
    <div
      className={`flex items-center gap-3 rounded-full border border-line bg-card px-5 transition-all duration-150 focus-within:border-forest focus-within:ring-2 focus-within:ring-forest/20 ${
        isLarge ? 'h-14' : 'h-10 px-4'
      } ${className}`}
    >
      <Search aria-hidden className={isLarge ? 'h-5 w-5 text-forest' : 'h-4 w-4 text-muted'} />
      <input
        ref={ref}
        value={value}
        className={`h-full w-full bg-transparent font-sans text-ink placeholder:text-muted focus:outline-none ${
          isLarge ? 'text-base' : 'text-sm'
        }`}
        {...rest}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={onClear}
          className="cursor-pointer rounded-full p-1 text-muted hover:bg-sage hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
});
