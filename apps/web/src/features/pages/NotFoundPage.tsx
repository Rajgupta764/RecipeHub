import { ChefHat } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/ui/PageHeader';
import { Reveal } from '../../components/ui/Reveal';

export function NotFoundPage() {
  return (
    <>
      <PageHeader
        eyebrow="Error 404"
        title={
          <>
            Lost in the <span className="italic text-accent-green">kitchen?</span>
          </>
        }
        description="The page you're looking for doesn't exist, moved, or maybe got eaten."
        crumbs={[{ label: 'Page not found' }]}
      />

      <div className="container-page flex flex-col items-center py-20 text-center">
        <Reveal className="flex flex-col items-center">
          <span className="flex h-24 w-24 items-center justify-center rounded-full border border-forest/10 bg-tint text-accent-green shadow-soft">
            <ChefHat className="h-11 w-11" aria-hidden />
          </span>
          <p className="mt-8 font-heading text-7xl font-semibold leading-none text-ink-deep lg:text-8xl">
            404
          </p>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted-grey">
            Nothing cooking at this address. Head back home, or browse the full cookbook instead.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/"
              className="group inline-flex items-center gap-3 rounded-full bg-forest-deep py-2 pl-6 pr-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-forest-night"
            >
              Back to home
              <span
                aria-hidden
                className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-forest-deep transition-transform duration-150 group-hover:translate-x-0.5"
              >
                →
              </span>
            </Link>
            <Link
              to="/recipes"
              className="inline-flex h-11 items-center rounded-full border border-forest-deep/30 px-6 text-sm font-semibold text-forest-deep transition-all duration-150 hover:-translate-y-0.5 hover:bg-forest-deep hover:text-white"
            >
              Browse recipes
            </Link>
          </div>
        </Reveal>
      </div>
    </>
  );
}
