import { type ButtonHTMLAttributes, type ReactNode, forwardRef } from 'react';

type Variant = 'primary' | 'accent' | 'outline' | 'ghost' | 'icon';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  children?: ReactNode;
}

const base =
  'inline-flex items-center justify-center gap-2 font-sans font-semibold transition-all duration-150 ease-out ' +
  'disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] cursor-pointer';

const variants: Record<Variant, string> = {
  primary: 'bg-forest text-cream hover:bg-forest-dark',
  accent: 'bg-terracotta text-white hover:bg-terracotta-dark',
  outline: 'border border-forest text-forest bg-transparent hover:bg-forest hover:text-cream',
  ghost: 'text-ink hover:bg-sage',
  icon: 'rounded-full p-2 text-ink hover:bg-sage',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-4 text-sm rounded-full',
  md: 'h-11 px-6 text-sm rounded-full',
  lg: 'h-12 px-8 text-base rounded-full',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, className = '', children, disabled, ...rest },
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
    </button>
  );
});
