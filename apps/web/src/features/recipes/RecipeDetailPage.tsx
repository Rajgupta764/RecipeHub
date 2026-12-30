import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  CalendarPlus,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Heart,
  Link2,
  Share2,
  Timer,
  Utensils,
  Leaf,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/authStore';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FollowButton } from '../../components/ui/FollowButton';
import { RatingStars } from '../../components/ui/RatingStars';
import { ReportModal } from '../../components/ui/ReportModal';
import { ShareRecipeModal } from '../../components/ui/ShareRecipeModal';
import { Skeleton } from '../../components/ui/Skeleton';
import { SmartImage } from '../../components/ui/SmartImage';
import { useToast } from '../../components/ui/toastContext';
import { useJsonLd, usePageMeta } from '../../hooks/usePageMeta';
import { getErrorMessage } from '../../lib/api';
import { formatIngredientLine } from '../../lib/quantity';
import { fetchRecipe, type RecipeDetail } from '../../lib/recipes';
import { recipeJsonLd, truncateText } from '../../lib/seo';
import { recipeShareUrl } from '../../lib/sharing';
import { favoriteRecipe, likeRecipe, unfavoriteRecipe, unlikeRecipe } from '../../lib/social';
import { AddToPlannerModal } from './AddToPlannerModal';
import { AttemptsSection } from './AttemptsSection';
import { ReviewsSection } from './ReviewsSection';

const MIN_SERVINGS = 1;
const MAX_SERVINGS = 12;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function RecipeDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const status = useAuth((s) => s.status);
  const [servings, setServings] = useState<number | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [shareOpen, setShareOpen] = useState(false);
  const [attemptOpen, setAttemptOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['recipe', slug],
    queryFn: () => fetchRecipe(slug!),
    enabled: !!slug,
  });
  const queryClient = useQueryClient();

  const recipe = detailQuery.data;
  const factor = recipe && servings ? servings / recipe.servings : 1;

  const likeMutation = useMutation({
    mutationFn: async (next: boolean) => {
      if (!recipe) throw new Error('Recipe is not loaded yet');
      return next ? likeRecipe(recipe.id) : unlikeRecipe(recipe.id);
    },
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: ['recipe', slug] });
      const previous = queryClient.getQueryData<RecipeDetail>(['recipe', slug]);
      if (previous) {
        const wasLiked = previous.viewerHasLiked ?? false;
        queryClient.setQueryData<RecipeDetail>(['recipe', slug], {
          ...previous,
          viewerHasLiked: next,
          likeCount: Math.max(0, previous.likeCount + (next === wasLiked ? 0 : next ? 1 : -1)),
        });
      }
      return { previous };
    },
    onError: (err, _next, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['recipe', slug], context.previous);
      }
      toast(getErrorMessage(err), 'error');
    },
    onSuccess: (result) => {
      if (!result) return;
      queryClient.setQueryData<RecipeDetail>(['recipe', slug], (previous) =>
        previous
          ? { ...previous, viewerHasLiked: result.liked, likeCount: result.likeCount }
          : previous,
      );
    },
  });

  const favoriteMutation = useMutation({
    mutationFn: async (next: boolean) => {
      if (!recipe) throw new Error('Recipe is not loaded yet');
      return next ? favoriteRecipe(recipe.id) : unfavoriteRecipe(recipe.id);
    },
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: ['recipe', slug] });
      const previous = queryClient.getQueryData<RecipeDetail>(['recipe', slug]);
      if (previous) {
        queryClient.setQueryData<RecipeDetail>(['recipe', slug], {
          ...previous,
          viewerHasFavorite: next,
        });
      }
      return { previous };
    },
    onError: (err, _next, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['recipe', slug], context.previous);
      }
      toast(getErrorMessage(err), 'error');
    },
    onSuccess: (result) => {
      if (!result) return;
      queryClient.setQueryData<RecipeDetail>(['recipe', slug], (previous) =>
        previous ? { ...previous, viewerHasFavorite: result.favorited } : previous,
      );
      void queryClient.invalidateQueries({ queryKey: ['favorites'] });
      toast(result.favorited ? 'Saved to your recipes' : 'Removed from saved recipes');
    },
  });

  const seoPath = slug ? `/recipes/${slug}` : '/recipes';
  const seoTitle = recipe
    ? `${recipe.title} Recipe — ${recipe.cuisine.name} | RecipeHub`
    : 'Recipe | RecipeHub';
  const seoDescription = recipe
    ? truncateText(
        recipe.description ||
          `Cook ${recipe.title}, a ${recipe.isVeg ? 'vegetarian' : 'homemade'} ${recipe.cuisine.name} recipe from RecipeHub in ${recipe.prepTimeMin + recipe.cookTimeMin} minutes.`,
      )
    : 'Find the full ingredients and step-by-step instructions for this recipe on RecipeHub.';
  usePageMeta({
    title: seoTitle,
    description: seoDescription,
    path: seoPath,
    image: recipe?.coverImageUrl ?? undefined,
    imageAlt: recipe ? `${recipe.title} — RecipeHub` : undefined,
    type: 'article',
    noIndex: detailQuery.isError || recipe?.visibility === 'PRIVATE',
  });

  const recipeSchema = recipe
    ? recipeJsonLd({
        title: recipe.title,
        description: recipe.description,
        slug: recipe.slug,
        coverImageUrl: recipe.coverImageUrl,
        authorName: recipe.author.name,
        authorUsername: recipe.author.username,
        createdAt: recipe.createdAt,
        updatedAt: recipe.updatedAt,
        prepTimeMin: recipe.prepTimeMin,
        cookTimeMin: recipe.cookTimeMin,
        servings: recipe.servings,
        categoryName: recipe.category.name,
        cuisineName: recipe.cuisine.name,
        isVeg: recipe.isVeg,
        ingredients: recipe.ingredients.map((row) => {
          const line = formatIngredientLine({
            name: row.name,
            quantity: row.quantity,
            unit: row.unit,
            isStaple: row.isStaple,
          });
          const text = `${line.amount} ${line.name}`.replace(/\s+/g, ' ').trim();
          return row.isOptional ? `${text} (optional)` : text;
        }),
        instructions: [...recipe.instructions]
          .sort((a, b) => a.stepNumber - b.stepNumber)
          .map((step) => step.text),
        ratingAvg: recipe.ratingAvg,
        ratingCount: recipe.ratingCount,
      })
    : null;
  useJsonLd('recipe', recipeSchema);

  /** Anonymous visitors get sent to login and returned here afterwards. */
  function guard(action: () => void) {
    return () => {
      // The session refresh is still in flight — don't misclassify a signed-in
      // visitor as anonymous and bounce them to login mid-load.
      if (status === 'loading') return;
      if (status !== 'authenticated') {
        navigate('/login', {
          state: { from: `${location.pathname}${location.search}${location.hash}` },
        });
        return;
      }
      action();
    };
  }

  if (detailQuery.isLoading) {
    return (
      <div className="container-page section space-y-6">
        <Skeleton className="h-[420px] w-full rounded-panel" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-5 w-1/2" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Skeleton className="h-72 lg:col-span-2" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (detailQuery.isError || !recipe) {
    return (
      <div className="container-page section">
        <EmptyState
          icon={<Utensils className="h-12 w-12" />}
          title="Recipe not found"
          description="This recipe may have been removed, or the link is wrong."
        />
        <div className="mt-6 text-center">
          <Link to="/" className="text-sm font-semibold text-forest-deep hover:underline">
            Back to Discover
          </Link>
        </div>
      </div>
    );
  }

  const baseServings = recipe.servings;
  const currentServings = servings ?? baseServings;
  const liked = recipe.viewerHasLiked ?? false;
  const favorited = recipe.viewerHasFavorite ?? false;

  const toggleChecked = (index: number) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const shareUrl = recipeShareUrl(recipe.slug, window.location.origin);

  return (
    <div className="container-page section">
      {/* Hero — DESIGN §5.3 */}
      <div className="relative h-[360px] overflow-hidden rounded-panel bg-tint lg:h-[480px]">
        {recipe.coverImageUrl ? (
          <SmartImage
            src={recipe.coverImageUrl}
            alt={recipe.title}
            className="h-full w-full object-cover"
            fallbackIcon={<Utensils className="h-12 w-12" aria-hidden />}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-grey">
            <Utensils className="h-10 w-10 text-forest/30" aria-hidden />
            No photo yet
          </div>
        )}

        {recipe.visibility === 'PRIVATE' && (
          <span className="absolute left-4 top-4 rounded-full bg-forest-deep px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-white">
            Private
          </span>
        )}

        <div className="absolute right-4 top-4 flex gap-2">
          <button
            type="button"
            aria-label={liked ? 'Unlike recipe' : 'Like recipe'}
            aria-pressed={liked}
            aria-busy={status === 'loading' || likeMutation.isPending}
            disabled={status === 'loading' || likeMutation.isPending}
            onClick={guard(() => likeMutation.mutate(!liked))}
            className="cursor-pointer rounded-full bg-card p-2.5 text-ink-deep shadow-soft transition-colors hover:bg-tint disabled:cursor-wait disabled:opacity-70"
          >
            <Heart
              className={`h-5 w-5 ${liked ? 'fill-terracotta text-terracotta' : ''}`}
              aria-hidden
            />
          </button>
          <button
            type="button"
            aria-label={favorited ? 'Remove from saved' : 'Save recipe'}
            aria-pressed={favorited}
            aria-busy={status === 'loading' || favoriteMutation.isPending}
            disabled={status === 'loading' || favoriteMutation.isPending}
            onClick={guard(() => favoriteMutation.mutate(!favorited))}
            className="cursor-pointer rounded-full bg-card p-2.5 text-ink-deep shadow-soft transition-colors hover:bg-tint disabled:cursor-wait disabled:opacity-70"
          >
            <Bookmark
              className={`h-5 w-5 ${favorited ? 'fill-forest-deep text-forest-deep' : ''}`}
              aria-hidden
            />
          </button>
          <button
            type="button"
            aria-label="Share recipe"
            onClick={() => setShareOpen(true)}
            className="cursor-pointer rounded-full bg-card p-2.5 text-ink-deep shadow-soft transition-colors hover:bg-tint"
          >
            <Share2 className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </div>

      {/* Header block */}
      <header className="mt-8 max-w-3xl">
          <p className="eyebrow">
            {recipe.category.name} · {recipe.cuisine.name} · Serves {baseServings}
            {recipe.isVeg && (
              <span className="ml-2 inline-flex items-center gap-1 text-veg">
                <Leaf className="h-3 w-3" aria-hidden /> Veg
              </span>
            )}
          </p>
        <h1 className="mt-3 font-heading text-4xl font-semibold leading-tight text-ink-deep lg:text-5xl">
          {recipe.title}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-grey">{recipe.description}</p>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          {/* Creator */}
          <div className="flex items-center gap-3">
            <Link
              to={`/profile/${recipe.author.username}`}
              className="flex items-center gap-3"
              aria-label={`${recipe.author.name}'s profile`}
            >
              {recipe.author.avatarUrl ? (
                <img
                  src={recipe.author.avatarUrl}
                  alt=""
                  className="h-11 w-11 rounded-full object-cover ring-2 ring-forest/10"
                />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-forest-deep font-semibold text-cream ring-2 ring-forest/10">
                  {initials(recipe.author.name)}
                </span>
              )}
              <span className="font-semibold text-ink-deep">{recipe.author.name}</span>
            </Link>
            <FollowButton
              userId={recipe.author.id}
              initialFollowing={recipe.isFollowingAuthor}
              isOwner={recipe.isOwner}
            />
          </div>

          <span className="hidden h-6 w-px bg-forest/10 sm:block" aria-hidden />

          <div className="flex items-center gap-2">
            <RatingStars value={recipe.ratingAvg} size="sm" />
            <span className="text-sm text-muted-grey">({recipe.ratingCount})</span>
          </div>

          <span className="hidden h-6 w-px bg-forest/10 sm:block" aria-hidden />

          <span className="flex items-center gap-1.5 text-sm text-muted-grey">
            <Heart
              className={`h-4 w-4 ${liked ? 'fill-terracotta text-terracotta' : ''}`}
              aria-hidden
            />
            {recipe.likeCount}
          </span>
          {recipe.viewerRating ? (
            <span className="text-sm text-muted-grey">You rated {recipe.viewerRating}★</span>
          ) : null}
        </div>

        {/* Meta row + serving adjuster */}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-y border-forest/10 py-4 text-sm text-ink-deep">
          <span className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-accent-green" aria-hidden />
            <strong>{recipe.prepTimeMin}</strong> min prep
          </span>
          <span className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-accent-green" aria-hidden />
            <strong>{recipe.cookTimeMin}</strong> min cook
          </span>
          <span className="flex items-center gap-2">
            <Utensils className="h-4 w-4 text-accent-green" aria-hidden />
            Serves <strong>{currentServings}</strong>
          </span>
          <span className="flex items-center gap-1 rounded-full border border-forest/10 bg-card px-1 py-0.5">
            <button
              type="button"
              aria-label="Decrease servings"
              disabled={currentServings <= MIN_SERVINGS}
              onClick={() => setServings(Math.max(MIN_SERVINGS, currentServings - 1))}
              className="cursor-pointer rounded-full p-1 text-ink-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <strong className="min-w-6 text-center tabular-nums">{currentServings}</strong>
            <button
              type="button"
              aria-label="Increase servings"
              disabled={currentServings >= MAX_SERVINGS}
              onClick={() => setServings(Math.min(MAX_SERVINGS, currentServings + 1))}
              className="cursor-pointer rounded-full p-1 text-ink-deep hover:bg-tint disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </span>
          {servings !== null && servings !== baseServings && (
            <button
              type="button"
              onClick={() => setServings(null)}
              className="cursor-pointer text-xs font-semibold text-accent-green hover:underline"
            >
              Reset to original ({baseServings})
            </button>
          )}
        </div>
      </header>

      {/* Two-column — DESIGN §5.3 */}
      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {/* Ingredients checklist */}
          <section className="rounded-panel border border-forest/10 bg-card p-6">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-heading text-2xl font-semibold text-ink-deep">Ingredients</h2>
              <span className="text-sm text-muted-grey">for {currentServings} serving{currentServings === 1 ? '' : 's'}</span>
            </div>
            <ul className="mt-5 divide-y divide-forest/10">
              {recipe.ingredients.map((row, index) => {
                const line = formatIngredientLine({
                  name: row.name,
                  quantity: row.quantity * factor,
                  unit: row.unit,
                  isStaple: row.isStaple,
                });
                return (
                <li key={row.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-3">
                    <input
                      type="checkbox"
                      checked={checked.has(index)}
                      onChange={() => toggleChecked(index)}
                      className="h-4 w-4 shrink-0 cursor-pointer accent-forest-deep"
                    />
                    <span
                      className={`min-w-0 flex-1 text-sm ${
                        checked.has(index) ? 'text-muted-grey line-through' : 'text-ink-deep'
                      }`}
                    >
                      <strong className="font-semibold">{line.amount}</strong> {line.name}
                      {row.isOptional && (
                        <span className="ml-1 text-xs text-muted-grey">(optional)</span>
                      )}
                    </span>
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        row.isStaple ? 'bg-tint' : 'bg-veg'
                      }`}
                      aria-hidden
                    />
                  </label>
                </li>
                );
              })}
            </ul>
          </section>

          {/* Instructions */}
          <section>
            <h2 className="font-heading text-2xl font-semibold text-ink-deep">Instructions</h2>
            <ol className="mt-5 space-y-6">
              {recipe.instructions.map((step) => (
                <li key={step.stepNumber} className="flex gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forest-deep font-semibold text-cream">
                    {step.stepNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="leading-relaxed text-ink-deep">{step.text}</p>
                    {step.imageUrl && (
                      <img
                        src={step.imageUrl}
                        alt={`Step ${step.stepNumber}`}
                        className="mt-3 max-h-72 w-full rounded-card object-cover"
                      />
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Right sticky rail */}
        <aside className="lg:sticky lg:top-24 lg:h-fit lg:space-y-4">
          <div className="rounded-panel border border-forest/10 bg-card p-5">
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={guard(() => favoriteMutation.mutate(!favorited))}
                aria-pressed={favorited}
                aria-busy={status === 'loading' || favoriteMutation.isPending}
                disabled={status === 'loading' || favoriteMutation.isPending}
              >
                <Bookmark
                  className={`h-4 w-4 ${favorited ? 'fill-forest-deep text-forest-deep' : ''}`}
                  aria-hidden
                />
                {favorited ? 'Saved' : 'Save'}
              </Button>
              <Button variant="ghost" onClick={() => setShareOpen(true)} aria-label="Share recipe">
                <Share2 className="h-4 w-4" aria-hidden />
                Share
              </Button>
            </div>
          </div>

          <div className="rounded-panel bg-tint p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-forest-deep">
              Nutrition info
            </p>
            <p className="mt-2 text-sm text-muted-grey">Coming soon — detailed macros land in Phase 8.</p>
          </div>

          <div className="rounded-panel border-2 border-accent-green/40 p-5 text-center">
            <p className="font-heading text-lg font-semibold text-ink-deep">I Tried This</p>
            <p className="mt-1 text-sm text-muted-grey">Share a photo of your attempt.</p>
            <Button
              variant="primary"
              size="sm"
              className="mt-3"
              onClick={guard(() => setAttemptOpen(true))}
            >
              <Camera className="h-4 w-4" aria-hidden /> Upload photo
            </Button>
          </div>

          <Button
            variant="primary"
            className="w-full"
            onClick={guard(() => setPlannerOpen(true))}
          >
            <CalendarPlus className="h-4 w-4" aria-hidden /> Add to planner
          </Button>
          <p className="text-center text-xs text-muted-grey">
            Picks this recipe&rsquo;s {currentServings} serving{currentServings === 1 ? '' : 's'} —
            you can adjust before adding.
          </p>
        </aside>
      </div>

      {plannerOpen && (
        <AddToPlannerModal
          recipe={recipe}
          initialServings={currentServings}
          onClose={() => setPlannerOpen(false)}
        />
      )}

      {shareOpen && (
        <ShareRecipeModal
          open={shareOpen}
          title={recipe.title}
          url={shareUrl}
          isPrivate={recipe.visibility === 'PRIVATE'}
          onClose={() => setShareOpen(false)}
        />
      )}

      {/* Reviews + comments (FEATURES D1–D3) */}
      <ReviewsSection recipe={recipe} />

      {/* Community attempts gallery (FEATURES D6) */}
      <AttemptsSection
        recipe={recipe}
        uploadOpen={attemptOpen}
        onUploadOpen={() => setAttemptOpen(true)}
        onUploadClose={() => setAttemptOpen(false)}
      />

      {/* Owner edit affordance */}
      {recipe.isOwner && (
        <div className="mt-10 flex justify-end gap-3 border-t border-forest/10 pt-6">
          <Link to={`/recipes/${recipe.slug}/edit`}>
            <Button variant="outline">Edit recipe</Button>
          </Link>
        </div>
      )}

      <div className="mt-8 flex items-center justify-between gap-2 text-xs text-muted-grey">
        <span className="flex items-center gap-2" aria-hidden>
          <Link2 className="h-3.5 w-3.5" />
          <span>/recipes/{recipe.slug}</span>
        </span>
        {!recipe.isOwner && status === 'authenticated' && (
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="flex cursor-pointer items-center gap-1 hover:text-terracotta"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden /> Report recipe
          </button>
        )}
      </div>

      <ReportModal
        open={reportOpen}
        targetType="RECIPE"
        targetId={recipe.id}
        label="recipe"
        onClose={() => setReportOpen(false)}
      />
    </div>
  );
}
