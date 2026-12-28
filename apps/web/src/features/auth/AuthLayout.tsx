import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface AuthLayoutProps {
  eyebrow: string;
  headline: ReactNode;
  description: string;
  benefits: string[];
  cardTitle: string;
  cardDescription: string;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * Dark-forest split panel: left = brand copy on an organic blob,
 * right = white rounded form card. Panel collapses on mobile, where the
 * card carries the eyebrow.
 */
export function AuthLayout({
  eyebrow,
  headline,
  description,
  benefits,
  cardTitle,
  cardDescription,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <section className="relative isolate overflow-hidden bg-cream-warm">
      <div className="grid grid-cols-1 lg:min-h-[calc(100vh-48px)] lg:grid-cols-2">
        {/* Left — dark copy panel */}
        <div className="relative hidden overflow-hidden bg-forest-deep lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20">
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-y-0 right-0 z-0 h-full w-[45%]"
          >
            <path
              d="M34,0 C29,5 25,8 27,14 C30,23 12,27 11,39 C10,51 27,53 25,63 C23,73 11,77 12,87 C13,94 17,98 19,100 L100,100 L100,0 Z"
              className="fill-accent-green/15"
            />
          </svg>
          <img
            src="/ingredients/leaf.png"
            alt=""
            aria-hidden
            className="animate-float-slow absolute left-10 top-16 z-0 w-20 opacity-70 blur-[1px]"
          />
          <img
            src="/ingredients/almond.png"
            alt=""
            aria-hidden
            className="animate-float absolute bottom-20 right-10 z-0 w-12 opacity-70"
          />

          <div className="relative z-10 max-w-md">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 font-heading text-sm font-bold text-cream">
                R
              </span>
              <span className="font-heading text-lg font-semibold text-cream">
                Recipe<span className="italic text-accent-green">Hub</span>
              </span>
            </Link>

            <p className="mt-10 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-cream/70">
              <span className="h-px w-8 bg-accent-green" aria-hidden />
              {eyebrow}
            </p>
            <p className="mt-3 font-heading text-4xl font-semibold leading-[1.1] text-cream xl:text-5xl">
              {headline}
            </p>
            <p className="mt-4 text-base leading-relaxed text-cream/75">{description}</p>

            <ul className="mt-8 space-y-3.5">
              {benefits.map((benefit) => (
                <li key={benefit} className="flex items-center gap-3 text-sm text-cream/85">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-green/20 text-accent-green">
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  {benefit}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right — form card */}
        <div className="flex items-center justify-center px-6 py-14 lg:px-12">
          <div className="w-full max-w-md rounded-panel border border-forest/10 bg-card p-8 shadow-soft">
            <p className="eyebrow lg:hidden">{eyebrow}</p>
            <h1 className="mt-2 font-heading text-3xl font-semibold text-ink-deep">{cardTitle}</h1>
            <p className="mt-2 text-sm text-muted-grey">{cardDescription}</p>
            {children}
            <div className="mt-6 text-center text-sm text-muted-grey">{footer}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
