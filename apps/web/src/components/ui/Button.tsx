import { ArrowRight } from 'lucide-react';
import { type ButtonHTMLAttributes, type ReactNode, forwardRef } from 'react';

type Variant = 'primary' | 'accent' | 'outline' | 'ghost' | 'icon' | 'light';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Primary CTA style: appends the hero's circular arrow badge. */
  withArrow?: boolean;
  children?: ReactNode;
}

const base =
  'inline-flex items-center justify-center gap-2 font-sans font-semibold transition-all duration-150 ease-out ' +
  'hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] active:translate-y-0 cursor-pointer';

const variants: Record<Variant, string> = {
  primary: 'bg-forest-deep text-white hover:bg-forest-night',
  accent: 'bg-terracotta text-white hover:bg-terracotta-dark',
  outline: 'border border-forest-deep/30 text-forest-deep bg-transparent hover:bg-forest-deep hover:text-white',
  ghost: 'text-ink hover:bg-tint',
  icon: 'rounded-full p-2 text-ink hover:bg-tint',
  light: 'bg-cream text-forest-deep hover:bg-white',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-4 text-sm rounded-full',
  md: 'h-11 px-6 text-sm rounded-full',
  lg: 'h-12 px-8 text-base rounded-full',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, withArrow = false, className = '', children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && (
        <span
          aria-hidden
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
      {withArrow && !loading && (
        <span
          aria-hidden
          className="ml-1 flex h-7 w-7 items-center justify-center rounded-full bg-cream text-forest-deep transition-transform duration-150 group-hover:translate-x-0.5"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  );
});
