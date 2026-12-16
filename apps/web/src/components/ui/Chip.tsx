import { X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { createElement, type ReactNode } from 'react';

type Variant = 'solid' | 'soft' | 'outline' | 'leaf' | 'glass';

interface ChipProps {
  variant?: Variant;
  icon?: LucideIcon | ReactNode;
  children: ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
}

const variants: Record<Variant, string> = {
  solid: 'bg-forest-deep text-white',
  soft: 'bg-tint text-ink-deep border border-forest/10',
  outline: 'bg-card text-ink-deep border border-forest/15',
  leaf: 'bg-accent-green/15 text-forest-deep border border-accent-green/30',
  glass: 'bg-white/10 text-white border border-white/25 backdrop-blur-md',
};

export function Chip({
  variant = 'soft',
  icon,
  children,
  onRemove,
  removeLabel,
  className = '',
}: ChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${variants[variant]} ${className}`}
    >
      {typeof icon === 'function'
        ? createElement(icon, { className: 'h-3.5 w-3.5 shrink-0', 'aria-hidden': true })
        : icon}
      {children}
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel ?? 'Remove'}
          onClick={onRemove}
          className="-mr-1 cursor-pointer rounded-full p-0.5 transition-colors hover:bg-black/10"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      )}
    </span>
  );
}
