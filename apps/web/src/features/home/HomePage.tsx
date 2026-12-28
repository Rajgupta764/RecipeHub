import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  ChefHat,
  Clock,
  Flame,
  Leaf,
  Search,
  Sparkles,
  Star,
  Timer,
  Utensils,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/authStore';
import { Button } from '../../components/ui/Button';
import { CategoryCard } from '../../components/ui/CategoryCard';
import { CreatorCard } from '../../components/ui/CreatorCard';
import { RecipeCard } from '../../components/ui/RecipeCard';
import { Reveal } from '../../components/ui/Reveal';
import { SectionHeading, SwooshWord } from '../../components/ui/SectionHeading';
import { Skeleton } from '../../components/ui/Skeleton';
import { SmartImage } from '../../components/ui/SmartImage';
import { StatItem } from '../../components/ui/StatItem';
import { TestimonialCard } from '../../components/ui/TestimonialCard';
import { useToast } from '../../components/ui/toastContext';
import { STATIC_RECIPES } from '../../data/recipes';
import { api } from '../../lib/api';
import { fetchKitchens, formatINR } from '../../lib/marketplace';
import {
  fetchCatalog,
  fetchPopularCooks,
  fetchRecipes,
  fetchTestimonials,
  toCardData,
  type PopularCook,
  type Testimonial,
} from '../../lib/recipes';

const TESTIMONIALS = [
  {
    quote:
      'I typed in paneer, onions and half a bunch of coriander — dinner was decided in ten minutes. This is how recipe sites should work.',
    name: 'Ananya Rao',
    role: 'Home cook · Bengaluru',
  },
  {
    quote:
      'The planner finally ended the “what are we eating this week” argument in our house. Sunday prep takes twenty minutes now.',
    name: 'Marcus D’Souza',
    role: 'Meal prepper · Mumbai',
  },
  {
    quote:
      'I shared my grandmother’s rajma recipe and it became one of the most cooked dishes on the site. Pure joy.',
    name: 'Priya Sharma',
    role: 'Creator · Delhi',
  },
];

const HOW_IT_WORKS = [
  {
    icon: Search,
    title: 'Tell us your kitchen',
    description: 'Type the ingredients you already have, pick a meal type, and set your time budget.',
  },
  {
    icon: Sparkles,
    title: 'Get smart matches',
    description: 'We rank thousands of community recipes against your pantry in seconds.',
  },
  {
    icon: ChefHat,
    title: 'Cook, rate & share',
    description: 'Follow the steps, save it to your planner, then publish your own version.',
  },
];

function FollowButton({ cook }: { cook: PopularCook }) {
  const status = useAuth((s) => s.status);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const serverFollowing = cook.isFollowing ?? false;
  const [following, setFollowing] = useState(serverFollowing);
  const [seenInitial, setSeenInitial] = useState(serverFollowing);

  // Adjust local state when the server value changes (refetch after follow).
  if (seenInitial !== serverFollowing) {
    setSeenInitial(serverFollowing);
    setFollowing(serverFollowing);
  }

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
  const testimonialsQuery = useQuery({
    queryKey: ['testimonials'],
    queryFn: fetchTestimonials,
    staleTime: 5 * 60_000,
  });
  const kitchensQuery = useQuery({
    queryKey: ['kitchens'],
    queryFn: fetchKitchens,
    staleTime: 60_000,
  });

  const catalog = catalogQuery.data;
  const trending = trendingQuery.data?.items ?? [];
  const grid = trending.slice(0, 8);
  const seasonal = trending[0];
  const seasonalInfo = seasonal ? STATIC_RECIPES.find((r) => r.slug === seasonal.slug) : undefined;

  // Real 5★ reviews first; pad with editorial quotes so the row always has 3.
  const realTestimonials = (testimonialsQuery.data ?? []).slice(0, 3);
  const testimonials: Testimonial[] =
    realTestimonials.length > 0
      ? [...realTestimonials, ...TESTIMONIALS].slice(0, 3)
      : TESTIMONIALS;

  const stats = [
    {
      value: catalog ? `${catalog.stats.recipeCount.toLocaleString()}+` : '—',
      label: 'Recipes',
      icon: ChefHat,
    },
    {
      value: catalog && catalog.stats.avgPrepTimeMin > 0 ? `${catalog.stats.avgPrepTimeMin} min` : '—',
      label: 'Avg. Prep',
      icon: Clock,
    },
    {
      value: catalog ? `${catalog.stats.cuisineCount}+` : '—',
      label: 'Cuisines',
      icon: Utensils,
    },
  ];

  const dbCategories = (catalog?.categories ?? []).slice(0, 4);
  const categoryCards = [
    ...dbCategories.map((cat) => ({
      key: cat.slug,
      name: cat.name,
      to: `/recipes?category=${cat.slug}`,
      imageUrl: cat.imageUrl as string | null,
      icon: undefined as typeof Leaf | undefined,
    })),
    { key: 'vegan', name: 'Vegan', to: '/recipes?veg=1', imageUrl: null, icon: Leaf },
    { key: 'quick', name: 'Quick meals', to: '/recipes?maxTime=30', imageUrl: null, icon: Timer },
  ];
  const categoriesLoading = catalogQuery.isLoading;

  const { toast } = useToast();
  function handleNewsletter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    toast('You’re on the list — fresh recipes land in your inbox every Friday.');
    form.reset();
  }

  const BOWL_FALLBACK =
    'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=70';
  const [bowlSrc, setBowlSrc] = useState('/images/bowl.png');

  return (
    <>
      {/* Editorial hero — full-bleed with organic forest blob */}
      <section className="relative isolate -mt-20 overflow-hidden bg-cream-warm lg:min-h-screen">
        {/* Desktop organic blob — dark forest-green, bleeds off right + bottom */}
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-y-0 right-0 z-0 hidden h-full w-[52%] lg:block xl:w-[54%]"
        >
          <defs>
            <radialGradient id="blobDepth" cx="55%" cy="38%" r="80%">
              <stop offset="0%" stopColor="#1E5440" />
              <stop offset="55%" stopColor="#153D2B" />
              <stop offset="100%" stopColor="#0E2E20" />
            </radialGradient>
          </defs>
          <path
            d="M36,0 C31,4 27,7 29,13 C32,22 19,25 18,36 C17,47 34,49 33,59 C32,69 19,73 20,83 C21,92 26,97 28,100 L100,100 L100,0 Z"
            fill="url(#blobDepth)"
          />
        </svg>

        {/* Left — editorial copy */}
        <div className="relative z-10 px-6 pb-14 pt-[108px] lg:px-14 lg:pb-20 lg:pt-[132px] xl:px-16">
          <div className="lg:max-w-[520px] xl:max-w-[640px] 2xl:max-w-[720px]">
            <p className="hero-rise flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.14em] text-accent-green">
              <span className="h-px w-8 bg-accent-green" aria-hidden />
              Chef's picks
            </p>

            <h1
              className="hero-rise mt-5 font-heading text-[36px] font-semibold leading-[1.05] tracking-tight text-ink-deep sm:text-[48px] lg:text-[54px] xl:text-[64px] 2xl:text-[76px]"
              style={{ animationDelay: '0.08s' }}
            >
              Discover <span className="italic">your</span>
              <br />
              <span className="relative inline-block italic text-accent-green">
                next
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
              </span>{' '}
              favorite dish
            </h1>

            <p
              className="hero-rise mt-6 max-w-md text-base leading-relaxed text-muted-grey"
              style={{ animationDelay: '0.16s' }}
            >
              Beautifully crafted recipes from home cooks — tell us what's in your kitchen and
              we'll tell you what to cook.
            </p>

            {/* CTAs */}
            <div
              className="hero-rise mt-8 flex flex-wrap items-center gap-5"
              style={{ animationDelay: '0.24s' }}
            >
              <Link
                to="/search"
                className="group inline-flex items-center gap-3 rounded-full bg-forest-deep py-2 pl-6 pr-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-forest-night"
              >
                Explore recipes
                <span
                  aria-hidden
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-forest-deep transition-transform duration-150 group-hover:translate-x-0.5"
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
              <Link
                to="/ai"
                className="group inline-flex items-center gap-2 text-sm font-semibold text-forest-deep underline-offset-4 transition-colors hover:text-forest-night hover:underline"
              >
                <Sparkles className="h-4 w-4 text-terracotta" aria-hidden />
                Cook with what you have
              </Link>
            </div>

            {/* Statistics — vertical dividers only */}
            <div
              className="hero-rise mt-10 grid grid-cols-3 divide-x divide-ink-deep/10"
              style={{ animationDelay: '0.32s' }}
            >
              {stats.map((s) => (
                <div key={s.label} className="px-4 first:pl-0 last:pr-0">
                  <s.icon className="h-5 w-5 text-accent-green" aria-hidden />
                  <p className="mt-2 font-sans text-[26px] font-bold leading-none tracking-tight text-ink-deep lg:text-[28px]">
                    {s.value}
                  </p>
                  <p className="mt-1.5 text-sm font-normal text-muted-grey">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Seasonal indicator */}
            <p
              className="hero-rise mt-8 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.12em] text-ink-deep"
              style={{ animationDelay: '0.4s' }}
            >
              <Leaf className="h-4 w-4 shrink-0 text-accent-green" aria-hidden />
              Now in season · Winter special
              <span className="h-px max-w-[220px] flex-1 bg-ink-deep/15" aria-hidden />
            </p>
          </div>
        </div>

        {/* Right — bowl composition on the green blob */}
        <div className="relative z-10 mt-2 min-h-[460px] overflow-hidden bg-forest-deep lg:absolute lg:inset-y-0 lg:right-0 lg:mt-0 lg:min-h-0 lg:w-[42%] lg:overflow-visible lg:bg-transparent xl:w-[44%]">
          {/* Mobile depth gradient (desktop uses the SVG blob's radialGradient) */}
          <div
            aria-hidden
            className="absolute inset-0 lg:hidden"
            style={{
              background:
                'radial-gradient(circle at 50% 35%, #1E5440 0%, #153D2B 55%, #0E2E20 100%)',
            }}
          />
          {/* Mobile — cream wave along the top edge */}
          <svg
            aria-hidden
            viewBox="0 0 600 60"
            preserveAspectRatio="none"
            className="absolute inset-x-0 top-0 z-10 h-12 w-full fill-cream-warm lg:hidden"
          >
            <path d="M0,0 H600 V18 C500,50 420,6 330,26 C240,46 120,8 0,32 Z" />
          </svg>

          <div className="absolute inset-0 flex items-center justify-center p-8 pt-16 lg:p-6 lg:pt-14">
            <img
              src={bowlSrc}
              onError={() => setBowlSrc(BOWL_FALLBACK)}
              alt="Overhead view of a fresh salad bowl with avocado, chickpeas and greens"
              fetchPriority="high"
              className="hero-reveal h-56 w-56 rounded-full object-cover drop-shadow-[0_28px_45px_rgba(0,0,0,0.35)] lg:h-72 lg:w-72 xl:h-[360px] xl:w-[360px] 2xl:h-[400px] 2xl:w-[400px]"
            />
          </div>

          {/* Scattered ingredient cutouts — decorative, desktop */}
          <img
            src="/ingredients/tomato.png"
            alt=""
            aria-hidden
            className="animate-float absolute left-3 top-24 hidden w-14 drop-shadow-[0_14px_18px_rgba(0,0,0,0.3)] lg:block lg:left-[8%] lg:top-24 lg:w-16"
          />
          <span className="absolute bottom-12 left-4 hidden lg:block">
            <img
              src="/ingredients/leaf.png"
              alt=""
              aria-hidden
              className="animate-float-slow w-20 drop-shadow-[0_14px_18px_rgba(0,0,0,0.3)] lg:w-24"
            />
          </span>
          <img
            src="/ingredients/blueberry.png"
            alt=""
            aria-hidden
            className="animate-float-slow absolute bottom-10 left-[38%] hidden w-12 drop-shadow-[0_12px_16px_rgba(0,0,0,0.3)] lg:block lg:w-14"
          />
          <img
            src="/ingredients/almond.png"
            alt=""
            aria-hidden
            className="animate-float absolute right-5 top-1/3 hidden w-10 drop-shadow-[0_12px_16px_rgba(0,0,0,0.3)] lg:block lg:w-12"
          />
          <span className="absolute bottom-20 right-10 hidden rotate-12 lg:block">
            <img
              src="/ingredients/almond.png"
              alt=""
              aria-hidden
              className="animate-float w-9 drop-shadow-[0_12px_16px_rgba(0,0,0,0.3)] lg:w-10"
            />
          </span>

          {/* Large blurred basil leaves — depth of field */}
          <span className="absolute left-[28%] top-14 hidden rotate-12 lg:block">
            <img
              src="/ingredients/leaf.png"
              alt=""
              aria-hidden
              className="animate-float-slow w-28 opacity-85 blur-[3px] drop-shadow-[0_16px_22px_rgba(0,0,0,0.25)] lg:w-36"
            />
          </span>
          <span className="absolute -bottom-4 -left-4 hidden -rotate-12 lg:block">
            <img
              src="/ingredients/leaf.png"
              alt=""
              aria-hidden
              className="animate-float w-36 opacity-70 blur-[4px] drop-shadow-[0_18px_26px_rgba(0,0,0,0.3)] lg:w-44"
            />
          </span>
          <span className="absolute -bottom-6 -right-4 hidden rotate-6 lg:block">
            <img
              src="/ingredients/leaf.png"
              alt=""
              aria-hidden
              className="animate-float-slow w-32 opacity-70 blur-[4px] drop-shadow-[0_18px_26px_rgba(0,0,0,0.3)] lg:w-40"
            />
          </span>

          {/* Tiny scattered seeds / grains */}
          {[
            { pos: 'left-[24%] top-40', size: 'h-1.5 w-1.5', color: 'bg-sand', delay: '0s' },
            { pos: 'left-[46%] top-32', size: 'h-1 w-1', color: 'bg-cream/70', delay: '1.2s' },
            { pos: 'right-[28%] top-44', size: 'h-1.5 w-1', color: 'bg-sand/90', delay: '2.1s' },
            { pos: 'left-[18%] bottom-36', size: 'h-1 w-1', color: 'bg-cream/60', delay: '0.6s' },
            { pos: 'right-[34%] bottom-40', size: 'h-2 w-1.5', color: 'bg-sand', delay: '1.7s' },
            { pos: 'left-[52%] bottom-28', size: 'h-1 w-1', color: 'bg-cream/70', delay: '2.6s' },
          ].map((seed) => (
            <span
              key={`${seed.pos}-${seed.delay}`}
              aria-hidden
              className={`absolute hidden rounded-full ${seed.pos} ${seed.size} ${seed.color} animate-float lg:block`}
              style={{ animationDelay: seed.delay }}
            />
          ))}

          {/* Floating chips */}
          <span className="absolute right-4 top-24 z-10 flex items-center gap-2 rounded-full bg-card px-4 py-2 text-xs font-semibold text-ink-deep shadow-chip lg:right-6 lg:top-24">
            <Leaf className="h-3.5 w-3.5 text-accent-green" aria-hidden />
            Spring greens · 12 min
          </span>
          <span className="absolute bottom-10 right-4 z-10 flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white shadow-chip backdrop-blur-md lg:right-6">
            <Flame className="h-3.5 w-3.5 text-[#F59E42]" aria-hidden />
            110 kcal · 15g protein
          </span>
        </div>
      </section>

      {/* Browse by category */}
      <section className="container-page section">
        <Reveal>
          <SectionHeading
            eyebrow="Browse by category"
            description="Jump straight to the meal you're planning — every tile opens a filtered recipe list."
          >
            What are we <SwooshWord>cooking?</SwooshWord>
          </SectionHeading>
        </Reveal>
        <div className="mt-10 grid grid-cols-3 gap-x-3 gap-y-6 sm:gap-6 lg:grid-cols-6">
          {categoriesLoading
            ? Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="flex flex-col items-center gap-3">
                  <Skeleton className="h-20 w-20 rounded-full sm:h-28 sm:w-28 lg:h-36 lg:w-36" />
                  <Skeleton className="h-4 w-16 sm:w-20" />
                </div>
              ))
            : categoryCards.map((cat) => (
                <CategoryCard
                  key={cat.key}
                  name={cat.name}
                  to={cat.to}
                  imageUrl={cat.imageUrl}
                  icon={cat.icon}
                />
              ))}
        </div>
      </section>

      {/* Chef's picks */}
      <section className="bg-card">
        <div className="container-page section">
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading eyebrow="Chef's picks" description="The dishes our community is cooking on repeat this week.">
              Popular this <SwooshWord>week</SwooshWord>
            </SectionHeading>
            <Link
              to="/recipes"
              className="group inline-flex items-center gap-2 text-sm font-semibold text-forest-deep transition-colors hover:text-accent-green"
            >
              View all recipes
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </Reveal>

          {trendingQuery.isLoading ? (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-card border border-forest/10 bg-card">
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
            <p className="mt-8 text-muted-grey">No recipes yet — be the first to share one.</p>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {grid.map((recipe, i) => (
                <Reveal key={recipe.id} delay={(i % 4) * 0.06}>
                  <RecipeCard recipe={toCardData(recipe)} />
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Cloud kitchens (Phase 9 — leader feedback) */}
      <section className="bg-tint">
        <div className="container-page section">
          <Reveal className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Cloud kitchens"
              description="Order hot food from home-run kitchens near you — cash on delivery and live tracking."
            >
              Hungry? Order from <SwooshWord>cloud kitchens</SwooshWord>
            </SectionHeading>
            <Link
              to="/kitchens"
              className="group inline-flex items-center gap-2 text-sm font-semibold text-forest-deep transition-colors hover:text-accent-green"
            >
              Browse all kitchens
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </Reveal>

          {kitchensQuery.isLoading ? (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 2 }, (_, i) => (
                <Skeleton key={i} className="h-64 w-full rounded-card" />
              ))}
            </div>
          ) : (kitchensQuery.data ?? []).length === 0 ? null : (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {(kitchensQuery.data ?? []).slice(0, 3).map((kitchen, i) => (
                <Reveal key={kitchen.id} delay={(i % 3) * 0.06}>
                  <Link
                    to={`/kitchens/${kitchen.slug}`}
                    className="group flex h-full flex-col overflow-hidden rounded-card border border-forest/10 bg-card shadow-soft transition-shadow hover:shadow-chip"
                  >
                    <div className="relative h-40 overflow-hidden bg-sage">
                      {kitchen.imageUrl && (
                        <img
                          src={kitchen.imageUrl}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                      <span
                        className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold ${
                          kitchen.isOpen ? 'bg-card text-veg' : 'bg-card text-terracotta'
                        }`}
                      >
                        {kitchen.isOpen ? 'Open now' : 'Closed'}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <h3 className="font-heading text-xl font-semibold text-forest-deep">
                        {kitchen.name}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium uppercase tracking-[0.1em] text-muted-grey">
                        {kitchen.area} · by @{kitchen.owner.username}
                      </p>
                      {kitchen.tagline && (
                        <p className="mt-2 text-sm leading-relaxed text-muted-grey">{kitchen.tagline}</p>
                      )}
                      <p className="mt-auto pt-4 text-sm font-semibold text-forest-deep">
                        {kitchen.dishCount} dish{kitchen.dishCount === 1 ? '' : 'es'}
                        {kitchen.minPriceCents !== null ? ` · from ${formatINR(kitchen.minPriceCents)}` : ''}
                      </p>
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Popular home cooks */}
      <section className="container-page section">
        <Reveal>
          <SectionHeading eyebrow="Community" description="Follow the cooks behind your favorite dishes.">
            Popular home <SwooshWord>cooks</SwooshWord>
          </SectionHeading>
        </Reveal>
        {cooksQuery.isLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-card" />
            ))}
          </div>
        ) : (cooksQuery.data ?? []).length === 0 ? (
          <p className="mt-8 text-muted-grey">Follow cooks to see them here.</p>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(cooksQuery.data ?? []).map((cook, i) => (
              <Reveal key={cook.id} delay={(i % 3) * 0.06}>
                <CreatorCard
                  name={cook.name}
                  username={cook.username}
                  avatarUrl={cook.avatarUrl}
                  meta={`${cook.recipesCount} recipe${cook.recipesCount === 1 ? '' : 's'}`}
                  action={<FollowButton cook={cook} />}
                />
              </Reveal>
            ))}
          </div>
        )}
      </section>

      {/* How it works */}
      <section className="bg-tint">
        <div className="container-page section">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="How it works"
              description="Three steps between an empty fridge and a plate you're proud of."
            >
              From pantry to plate in <SwooshWord>minutes</SwooshWord>
            </SectionHeading>
          </Reveal>
          <div className="relative mt-12">
            <span
              aria-hidden
              className="absolute left-[16%] right-[16%] top-9 hidden border-t border-dashed border-forest/25 lg:block"
            />
            <ol className="relative grid grid-cols-1 gap-10 lg:grid-cols-3">
              {HOW_IT_WORKS.map((step, i) => (
                <Reveal
                  as="li"
                  key={step.title}
                  delay={i * 0.1}
                  className="flex flex-col items-center px-4 text-center"
                >
                  <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full border border-forest/10 bg-card text-accent-green shadow-soft">
                    <step.icon className="h-7 w-7" aria-hidden />
                  </span>
                  <span className="mt-5 font-sans text-xs font-bold tracking-[0.16em] text-accent-green">
                    0{i + 1}
                  </span>
                  <h3 className="mt-1 font-heading text-xl font-semibold text-ink-deep">
                    {step.title}
                  </h3>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-grey">
                    {step.description}
                  </p>
                </Reveal>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Now in season */}
      {seasonal && (
        <section className="relative isolate overflow-hidden bg-forest-deep">
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-y-0 left-0 z-0 hidden h-full w-[42%] lg:block"
          >
            <path
              d="M66,0 C71,5 75,8 73,14 C70,23 88,27 89,39 C90,51 73,53 75,63 C77,73 89,77 88,87 C87,94 83,98 81,100 L0,100 L0,0 Z"
              className="fill-accent-green/15"
            />
          </svg>
          <img
            src="/ingredients/leaf.png"
            alt=""
            aria-hidden
            className="animate-float-slow absolute -left-6 bottom-10 z-0 hidden w-32 opacity-60 blur-[2px] lg:block"
          />

          <div className="container-page relative z-10 section grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
            <Reveal>
              <SectionHeading
                tone="dark"
                eyebrow="Now in season"
                description="Peak produce, cozy spices — the dish we're bookmarking this week."
              >
                Fresh from the <SwooshWord>winter</SwooshWord> garden
              </SectionHeading>
              <Link
                to="/recipes"
                className="group mt-8 inline-flex items-center gap-3 rounded-full bg-cream py-2 pl-6 pr-2 text-sm font-semibold text-forest-deep transition-colors duration-150 hover:bg-white"
              >
                Browse seasonal recipes
                <span
                  aria-hidden
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-forest-deep text-cream transition-transform duration-150 group-hover:translate-x-0.5"
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            </Reveal>

            <Reveal delay={0.1}>
              <Link
                to={`/recipes/${seasonal.slug}`}
                className="group block rounded-panel bg-card p-4 shadow-chip transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="relative overflow-hidden rounded-[20px]">
                  {seasonal.coverImageUrl ? (
                    <SmartImage
                      src={seasonal.coverImageUrl}
                      alt={seasonal.title}
                      className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <span className="flex aspect-[4/3] w-full items-center justify-center bg-gradient-to-br from-tint to-forest/10 text-forest/40">
                      <ChefHat className="h-10 w-10" aria-hidden />
                    </span>
                  )}
                  <span className="absolute left-4 top-4 rounded-full bg-card px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-forest-deep shadow-soft">
                    {seasonal.category.name} · {seasonal.cuisine.name}
                  </span>
                  {seasonalInfo && (
                    <span className="absolute bottom-4 right-4 flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                      <Flame className="h-3.5 w-3.5 text-[#F59E42]" aria-hidden />
                      {seasonalInfo.kcal} kcal · {seasonalInfo.protein}g protein
                    </span>
                  )}
                </div>
                <div className="flex items-start justify-between gap-3 px-2 pb-1 pt-4">
                  <div>
                    <h3 className="font-heading text-xl font-semibold text-ink-deep transition-colors group-hover:text-accent-green">
                      {seasonal.title}
                    </h3>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-grey">
                      <span className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" aria-hidden />
                        {seasonal.prepTimeMin + seasonal.cookTimeMin} min
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Star
                          className="h-3.5 w-3.5 fill-accent-green text-accent-green"
                          aria-hidden
                        />
                        {seasonal.ratingCount > 0 ? seasonal.ratingAvg.toFixed(1) : 'New'}
                      </span>
                    </p>
                  </div>
                  <span
                    aria-hidden
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest-deep text-cream transition-transform duration-150 group-hover:translate-x-0.5"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            </Reveal>
          </div>
        </section>
      )}

      {/* Stats + testimonials */}
      <section className="bg-card">
        <div className="container-page section">
          <Reveal>
            <SectionHeading
              align="center"
              eyebrow="Why RecipeHub"
              description="Real recipes from real kitchens — cooked, rated and shared by people like you."
            >
              Loved by home cooks <SwooshWord>everywhere</SwooshWord>
            </SectionHeading>
          </Reveal>
          <div className="mt-10 grid grid-cols-2 divide-x divide-ink-deep/10 gap-y-8 lg:grid-cols-4">
            {stats.map((s) => (
              <StatItem
                key={s.label}
                icon={s.icon}
                value={s.value}
                label={s.label}
                className="flex flex-col items-center px-6 text-center"
              />
            ))}
            <StatItem
              icon={UserCheck}
              value="12k+"
              label="Home cooks"
              className="flex flex-col items-center px-6 text-center"
            />
          </div>

          <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-3">
            {testimonials.map((t, i) => (
              <Reveal key={`${t.name}-${i}`} delay={i * 0.08}>
                <TestimonialCard {...t} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Newsletter */}
      <section className="relative isolate overflow-hidden bg-forest-deep">
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-y-0 right-0 z-0 hidden h-full w-[40%] lg:block"
        >
          <path
            d="M34,0 C29,5 25,8 27,14 C30,23 12,27 11,39 C10,51 27,53 25,63 C23,73 11,77 12,87 C13,94 17,98 19,100 L100,100 L100,0 Z"
            className="fill-accent-green/15"
          />
        </svg>
        <img
          src="/ingredients/blueberry.png"
          alt=""
          aria-hidden
          className="animate-float absolute left-8 top-12 z-0 hidden w-12 opacity-70 lg:block"
        />
        <img
          src="/ingredients/almond.png"
          alt=""
          aria-hidden
          className="animate-float-slow absolute bottom-12 right-16 z-0 hidden w-10 opacity-70 lg:block"
        />

        <div className="container-page relative z-10 section">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="flex items-center justify-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-cream/70">
              <span className="h-px w-8 bg-accent-green" aria-hidden />
              Stay in the loop
              <span className="h-px w-8 bg-accent-green" aria-hidden />
            </p>
            <h2 className="mt-3 font-heading text-3xl font-semibold leading-[1.1] text-cream lg:text-4xl">
              Fresh recipes, <span className="italic text-accent-green">every week</span>
            </h2>
            <p className="mt-4 text-base leading-relaxed text-cream/75">
              One email each Friday: three seasonal recipes, a pantry tip, and what the community
              is cooking right now. No spam, unsubscribe anytime.
            </p>
            <form
              onSubmit={handleNewsletter}
              className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row"
            >
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                required
                placeholder="you@example.com"
                className="h-12 min-w-0 flex-1 rounded-full border border-white/25 bg-white/10 px-5 text-sm text-white placeholder:text-cream/50 backdrop-blur-md focus:outline-none focus:ring-2 focus:ring-accent-green"
              />
              <button
                type="submit"
                className="group flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-cream px-6 text-sm font-semibold text-forest-deep transition-all duration-150 hover:-translate-y-0.5 hover:bg-white"
              >
                Subscribe
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </button>
            </form>
            <p className="mt-4 text-xs text-cream/50">
              Join 12,000+ cooks. We only send what we'd want to receive ourselves.
            </p>
          </Reveal>
        </div>
      </section>
    </>
  );
}
