import type { ReactNode } from 'react';

/** Hand-drawn swoosh underline for italic accent words in Playfair headlines. */
export function SwooshWord({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`relative inline-block italic text-accent-green ${className}`}>
      {children}
      <svg
        className="absolute -bottom-2 left-0 h-3 w-full"
        viewBox="0 0 120 12"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path
          d="M3 8.5C28 3.5 88 2.5 117 7"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

interface SectionHeadingProps {
  eyebrow: string;
  children: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  align?: 'left' | 'center';
  description?: ReactNode;
  className?: string;
  /** 'dark' = for forest-green sections (cream headline, muted-cream eyebrow). */
  tone?: 'light' | 'dark';
}

/** Eyebrow (green rule + leaf-green label) + Playfair headline. */
export function SectionHeading({
  eyebrow,
  children,
  as: Tag = 'h2',
  align = 'left',
  description,
  className = '',
  tone = 'light',
}: SectionHeadingProps) {
  const centered = align === 'center';
  const dark = tone === 'dark';
  return (
    <div className={`${centered ? 'flex flex-col items-center text-center' : ''} ${className}`}>
      <p
        className={`flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] ${
          dark ? 'text-cream/70' : 'text-accent-green'
        } ${centered ? 'justify-center' : ''}`}
      >
        <span className="h-px w-8 bg-accent-green" aria-hidden />
        {eyebrow}
      </p>
      <Tag
        className={`mt-3 max-w-3xl font-heading text-3xl font-semibold leading-[1.1] lg:text-4xl ${
          dark ? 'text-cream' : 'text-ink-deep'
        }`}
      >
        {children}
      </Tag>
      {description && (
        <p
          className={`mt-4 max-w-2xl text-base leading-relaxed ${
            dark ? 'text-cream/75' : 'text-muted-grey'
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}
