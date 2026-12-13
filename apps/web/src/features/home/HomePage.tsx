import { ArrowRight, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { SearchBar } from '../../components/ui/SearchBar';

const stats = [
  { value: '1,248', label: 'Recipes' },
  { value: '12 min', label: 'Avg. prep' },
  { value: '25+', label: 'Cuisines' },
];

const categories = ['Breakfast', 'Lunch', 'Dinner', 'Desserts', 'Snacks'];

export function HomePage() {
  return (
    <>
      {/* Editorial hero */}
      <section className="container-page pt-8 lg:pt-12">
        <div className="grid overflow-hidden rounded-panel border border-line bg-card lg:grid-cols-[1.05fr_1fr]">
          <div className="flex flex-col justify-center px-8 py-12 lg:px-14 lg:py-16">
            <p className="eyebrow">— Chef's picks</p>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-tight text-forest lg:text-6xl">
              Discover <span className="italic">your next</span> favorite dish
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-muted">
              Beautifully crafted recipes from home cooks — tell us what's in your kitchen and
              we'll tell you what to cook.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/search">
                <Button size="lg">
                  Explore recipes
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
              </Link>
              <span className="flex items-center gap-2 text-sm text-muted">
                <Clock className="h-4 w-4" aria-hidden />
                What can I cook in 12 min?
              </span>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-line pt-8">
              {stats.map((s) => (
                <div key={s.label}>
                  <p className="font-heading text-2xl font-semibold text-forest lg:text-3xl">
                    {s.value}
                  </p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                    {s.label}
                  </p>
                </div>
              ))}
            </div>

            <p className="eyebrow mt-8 flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-terracotta" aria-hidden />
              Now in season · Winter 26
            </p>
          </div>

          <div className="relative min-h-[320px] bg-forest lg:min-h-[560px]">
            <div
              aria-hidden
              className="absolute inset-0 bg-[radial-gradient(circle_at_70%_40%,rgba(217,119,69,0.25),transparent_55%)]"
            />
            <div className="relative flex h-full items-center justify-center p-10">
              <div className="flex h-56 w-56 items-center justify-center rounded-full border border-cream/20 bg-cream/10 lg:h-72 lg:w-72">
                <span className="text-center font-heading text-2xl italic text-cream lg:text-3xl">
                  Freshness
                  <br />
                  in <span className="not-italic">every bite</span>
                </span>
              </div>
              <span className="absolute left-8 top-10 rounded-full bg-card px-4 py-2 text-xs font-semibold text-ink shadow-soft">
                🥗 Spring greens · 12 min
              </span>
              <span className="absolute bottom-12 right-8 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-cream ring-1 ring-cream/20">
                110 kcal · 15g protein
              </span>
            </div>
          </div>
        </div>

        {/* Search bar */}
        <div className="mx-auto mt-10 max-w-2xl">
          <form action="/search" onSubmit={(e) => e.preventDefault()}>
            <SearchBar
              placeholder="What would you like to cook today?"
              aria-label="Search recipes"
              onClear={() => undefined}
              value=""
              onChange={() => undefined}
            />
          </form>
          <p className="mt-3 text-center text-sm text-muted">
            Or try{' '}
            <Link to="/search" className="font-medium text-terracotta underline-offset-4 hover:underline">
              What's in My Kitchen?
            </Link>{' '}
            — cook with what you already have.
          </p>
        </div>
      </section>

      {/* Categories */}
      <section className="container-page section">
        <p className="eyebrow">— Browse by meal</p>
        <h2 className="mt-2 text-3xl font-semibold lg:text-4xl">What are we cooking?</h2>
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((cat) => (
            <Link
              key={cat}
              to={`/search?category=${cat.toLowerCase()}`}
              className="group relative flex h-36 items-end overflow-hidden rounded-card border border-line bg-sage p-4 transition-transform duration-150 hover:-translate-y-0.5"
            >
              <span className="font-heading text-lg font-semibold text-forest">{cat}</span>
              <span className="absolute right-3 top-3 rounded-full bg-card/90 p-1.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                <ArrowRight className="h-4 w-4 text-forest" aria-hidden />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Trending placeholder */}
      <section className="bg-sage/60">
        <div className="container-page section">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow">— Trending now</p>
              <h2 className="mt-2 text-3xl font-semibold lg:text-4xl">Popular this week</h2>
            </div>
            <Link
              to="/search"
              className="text-sm font-semibold text-forest underline-offset-4 hover:underline"
            >
              View all →
            </Link>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex h-64 flex-col justify-end rounded-card border border-line bg-cream p-6"
              >
                <p className="eyebrow">Coming soon</p>
                <p className="mt-2 font-heading text-xl font-semibold text-forest">
                  Recipe feed lands in Phase 3
                </p>
                <p className="mt-1 text-sm text-muted">
                  Seed data + recipe cards unlock this section.
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
