import { ChevronRight, Home } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface Crumb {
  label: string;
  to?: string;
}

interface PageHeaderProps {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  crumbs?: Crumb[];
  children?: ReactNode;
}

/** Dark-green blob banner used as the header of every inner page. */
export function PageHeader({ eyebrow, title, description, crumbs, children }: PageHeaderProps) {
  return (
    <section className="relative isolate overflow-hidden bg-forest-deep">
      {/* Organic blob accent — bleeds off the right edge */}
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-y-0 right-0 z-0 hidden h-full w-[42%] lg:block"
      >
        <path
          d="M34,0 C29,5 25,8 27,14 C30,23 12,27 11,39 C10,51 27,53 25,63 C23,73 11,77 12,87 C13,94 17,98 19,100 L100,100 L100,0 Z"
          className="fill-accent-green/15"
        />
      </svg>

      <div className="relative z-10 container-page py-12 lg:py-16">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1.5 text-sm text-cream/60">
              <li className="flex items-center gap-1.5">
                <Link to="/" className="flex items-center gap-1 transition-colors hover:text-cream">
                  <Home className="h-3.5 w-3.5" aria-hidden />
                  Home
                </Link>
              </li>
              {crumbs.map((crumb) => (
                <li key={crumb.label} className="flex items-center gap-1.5">
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  {crumb.to ? (
                    <Link to={crumb.to} className="transition-colors hover:text-cream">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="text-cream">
                      {crumb.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}

        {eyebrow && (
          <p className="mt-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-cream/70">
            <span className="h-px w-8 bg-accent-green" aria-hidden />
            {eyebrow}
          </p>
        )}

        <h1 className="mt-3 max-w-3xl font-heading text-4xl font-semibold leading-[1.08] text-cream lg:text-5xl">
          {title}
        </h1>
        {description && (
          <p className="mt-4 max-w-xl text-base leading-relaxed text-cream/75">{description}</p>
        )}
        {children}
      </div>
    </section>
  );
}
