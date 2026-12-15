import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, UserPlus, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/authStore';
import { Button } from '../../components/ui/Button';
import { CreatorCard } from '../../components/ui/CreatorCard';
import { RecipeCard } from '../../components/ui/RecipeCard';
import { SearchBar } from '../../components/ui/SearchBar';
import { Skeleton } from '../../components/ui/Skeleton';
import { api } from '../../lib/api';
import {
  fetchCatalog,
  fetchPopularCooks,
  fetchRecipes,
  toCardData,
  type PopularCook,
  type RecipeSummary,
} from '../../lib/recipes';

function FeaturedGrid({ recipes }: { recipes: RecipeSummary[] }) {
  const [lead, ...rest] = recipes;
  const side = rest.slice(0, 2);
  if (!lead) return null;

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-3">
      <Link
        to={`/recipes/${lead.slug}`}
        className="group relative col-span-1 flex min-h-[360px] flex-col justify-end overflow-hidden rounded-card border border-line bg-sage p-6 lg:col-span-2 lg:min-h-[440px]"
      >
        {lead.coverImageUrl && (
          <img
            src={lead.coverImageUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        )}
        <div className="absolute inset-x-0 bottom-0 bg-forest/80 px-6 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-cream/80">
            {lead.category.name} · {lead.cuisine.name}
          </p>
          <h3 className="mt-1 font-heading text-2xl font-semibold text-cream">{lead.title}</h3>
          <p className="mt-1 line-clamp-1 text-sm text-cream/80">{lead.description}</p>
        </div>
      </Link>

      <div className="grid gap-6">
        {side.map((recipe) => (
          <Link
            key={recipe.id}
            to={`/recipes/${recipe.slug}`}
            className="group relative flex min-h-[168px] flex-col justify-end overflow-hidden rounded-card border border-line bg-sage p-5"
          >
            {recipe.coverImageUrl && (
              <img
                src={recipe.coverImageUrl}
                alt=""
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            )}
            <div className="absolute inset-x-0 bottom-0 bg-forest/80 px-5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-cream/80">
                {recipe.category.name}
              </p>
              <h3 className="line-clamp-1 font-heading text-lg font-semibold text-cream">
                {recipe.title}
              </h3>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function FollowButton({ cook }: { cook: PopularCook }) {
  const status = useAuth((s) => s.status);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [following, setFollowing] = useState(false);

  const followMutation = useMutation({
    mutationFn: async (next: boolean) => {
      const res = next
        ? await api.post<{ following: boolean; followersCount: number }>(
            `/users/${cook.id}/follow`,
          )
        : await api.delete<{ following: boolean; followersCount: number }>(
            `/users/${cook.id}/follow`,
          );
      return res.data;
    },
    onSuccess: (data) => {
      setFollowing(data.following);
      queryClient.invalidateQueries({ queryKey: ['popular-cooks'] });
    },
  });

  if (status === 'anonymous') {
    return (
      <Button size="sm" variant="outline" onClick={() => navigate('/login')}>
        <UserPlus className="h-4 w-4" aria-hidden /> Follow
      </Button>
    );
  }

  return (
    <Button
      size="sm"
      variant={following ? 'ghost' : 'outline'}
      loading={followMutation.isPending}
      onClick={() => followMutation.mutate(!following)}
    >
      {following ? (
        <>
          <UserCheck className="h-4 w-4" aria-hidden /> Following
        </>
      ) : (
        <>
          <UserPlus className="h-4 w-4" aria-hidden /> Follow
        </>
      )}
    </Button>
  );
}

export function HomePage() {
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog });
  const trendingQuery = useQuery({
    queryKey: ['recipes', 'trending'],
    queryFn: () => fetchRecipes({ sort: 'popular', limit: 8 }),
  });
  const cooksQuery = useQuery({
    queryKey: ['popular-cooks'],
    queryFn: fetchPopularCooks,
  });

  const catalog = catalogQuery.data;
  const trending = trendingQuery.data?.items ?? [];
  const featured = trending.slice(0, 3);
  const grid = trending.slice(0, 8);

  const stats = [
    { value: catalog ? catalog.stats.recipeCount.toLocaleString() : '—', label: 'Recipes' },
    {
      value: catalog && catalog.stats.avgPrepTimeMin > 0 ? `${catalog.stats.avgPrepTimeMin} min` : '—',
      label: 'Avg. prep',
    },
    { value: catalog ? `${catalog.stats.cuisineCount}+` : '—', label: 'Cuisines' },
  ];

  const categoryCards = (catalog?.categories ?? []).slice(0, 5);

  return (
    <>
      {/* Editorial hero — DESIGN §5.1 */}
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

            <div className="mt-8 flex flex-wrap items-center gap-5">
              <Link
                to="/search"
                className="group inline-flex items-center gap-3 rounded-full bg-forest py-2 pl-6 pr-2 text-sm font-semibold text-cream transition-colors hover:bg-forest-dark"
              >
                Explore recipes
                <span
                  aria-hidden
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-forest transition-transform duration-150 group-hover:translate-x-0.5"
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
              <Link
                to="/search"
                className="text-sm font-semibold text-forest underline-offset-4 hover:underline"
              >
                What can I cook in 12 min?
              </Link>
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

          <div className="relative min-h-[320px] overflow-hidden bg-forest lg:min-h-[560px]">
            <div
              aria-hidden
              className="absolute inset-0 bg-[radial-gradient(circle_at_70%_40%,rgba(217,119,69,0.25),transparent_55%)]"
            />
            {/* Organic curve dividing the light panel from the dark panel — DESIGN §5.1 */}
            <svg
              aria-hidden
              viewBox="0 0 100 600"
              preserveAspectRatio="none"
              className="absolute inset-y-0 left-0 hidden h-full w-14 fill-card lg:block"
            >
              <path d="M0,0 H45 C62,80 18,165 42,255 C66,345 22,430 46,515 C56,555 26,582 0,600 Z" />
            </svg>

            <div className="relative flex h-full items-center justify-center p-10 lg:pl-20">
              <img
                src="https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=70"
                alt="Top-down bowl of grains, avocado, chickpeas and fresh greens"
                fetchPriority="high"
                className="h-44 w-44 rounded-full object-cover shadow-soft lg:h-80 lg:w-80 xl:h-96 xl:w-96"
              />

              {/* Scattered ingredient cutouts — decorative */}
              <img
                src="/ingredients/tomato.png"
                alt=""
                aria-hidden
                className="animate-float absolute left-6 top-36 hidden w-16 lg:block"
              />
              <img
                src="/ingredients/leaf.png"
                alt=""
                aria-hidden
                className="animate-float-slow absolute right-8 top-8 hidden w-24 lg:block"
              />
              <img
                src="/ingredients/blueberry.png"
                alt=""
                aria-hidden
                className="animate-float-slow absolute bottom-12 left-14 hidden w-14 lg:block"
              />
              <img
                src="/ingredients/almond.png"
                alt=""
                aria-hidden
                className="animate-float absolute bottom-32 right-20 hidden w-12 lg:block"
              />

              <span className="absolute left-8 top-10 rounded-full bg-card px-4 py-2 text-xs font-semibold text-ink shadow-soft">
                Spring greens · 12 min
              </span>
              <span className="absolute bottom-12 right-8 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-cream ring-1 ring-cream/20">
                110 kcal · 15g protein
              </span>
            </div>
          </div>
        </div>

        {/* Search bar */}
        <div className="mx-auto mt-10 max-w-2xl">
          <form action="/search">
            <SearchBar
              name="q"
              placeholder="What would you like to cook today?"
              aria-label="Search recipes"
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
          {(catalogQuery.isLoading ? Array.from({ length: 5 }) : categoryCards).map((cat, i) => {
            const category = cat as
              | { id?: string; name?: string; slug?: string; imageUrl?: string | null }
              | undefined;
            return (
              <Link
                key={category?.id ?? i}
                to={category?.slug ? `/search?category=${category.slug}` : '/search'}
                className="group relative h-36 overflow-hidden rounded-card border border-line bg-sage transition-transform duration-150 hover:-translate-y-0.5"
              >
                {category?.imageUrl ? (
                  <img
                    src={category.imageUrl}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                ) : null}
                <span className="absolute inset-x-0 bottom-0 bg-forest/80 px-4 py-2.5 text-center font-heading text-lg font-semibold text-cream">
                  {category?.name ?? ' '}
                </span>
                <span className="absolute right-3 top-3 rounded-full bg-card/90 p-1.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                  <ArrowRight className="h-4 w-4 text-forest" aria-hidden />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Trending recipes */}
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

          {trendingQuery.isLoading ? (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-card border border-line bg-card">
                  <Skeleton className="h-48 w-full rounded-none" />
                  <div className="space-y-3 p-4">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-6 w-full" />
                    <Skeleton className="h-4 w-32" />
                  </div>
                </div>
              ))}
            </div>
          ) : grid.length === 0 ? (
            <p className="mt-8 text-muted">No recipes yet — be the first to share one.</p>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {grid.map((recipe) => (
                <RecipeCard key={recipe.id} recipe={toCardData(recipe)} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Popular home cooks */}
      <section className="container-page section">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">— Community</p>
            <h2 className="mt-2 text-3xl font-semibold lg:text-4xl">Popular home cooks</h2>
          </div>
        </div>
        {cooksQuery.isLoading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-card" />
            ))}
          </div>
        ) : (cooksQuery.data ?? []).length === 0 ? (
          <p className="mt-8 text-muted">Follow cooks to see them here.</p>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(cooksQuery.data ?? []).map((cook) => (
              <CreatorCard
                key={cook.id}
                name={cook.name}
                username={cook.username}
                avatarUrl={cook.avatarUrl}
                meta={`${cook.recipesCount} recipe${cook.recipesCount === 1 ? '' : 's'}`}
                action={<FollowButton cook={cook} />}
              />
            ))}
          </div>
        )}
      </section>

      {/* Featured recipes */}
      {featured.length > 0 && (
        <section className="bg-sage/60">
          <div className="container-page section">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="eyebrow">— Editor's table</p>
                <h2 className="mt-2 text-3xl font-semibold lg:text-4xl">Featured recipes</h2>
              </div>
            </div>
            <FeaturedGrid recipes={featured} />
          </div>
        </section>
      )}
    </>
  );
}
