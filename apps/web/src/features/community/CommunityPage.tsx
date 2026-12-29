import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, MessageCircle, Share2, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/authStore';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FollowButton } from '../../components/ui/FollowButton';
import { PageHeader } from '../../components/ui/PageHeader';
import { RecipeCard } from '../../components/ui/RecipeCard';
import { ShareRecipeModal } from '../../components/ui/ShareRecipeModal';
import { RecipeCardSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/toastContext';
import { getErrorMessage } from '../../lib/api';
import {
  fetchPopularCooks,
  fetchRecipes,
  toCardData,
  type RecipeDetail,
  type RecipeSummary,
} from '../../lib/recipes';
import { recipeShareUrl } from '../../lib/sharing';
import { likeRecipe, listFollowingFeed, unlikeRecipe } from '../../lib/social';

function timeAgo(iso: string): string {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function FeedCard({ recipe }: { recipe: RecipeSummary }) {
  const status = useAuth((s) => s.status);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [liked, setLiked] = useState(recipe.viewerHasLiked ?? false);
  const [likeCount, setLikeCount] = useState(recipe.likeCount);
  const [shareOpen, setShareOpen] = useState(false);
  const shareUrl = recipeShareUrl(recipe.slug, window.location.origin);

  const likeMutation = useMutation({
    mutationFn: (next: boolean) => (next ? likeRecipe(recipe.id) : unlikeRecipe(recipe.id)),
    onMutate: async (next) => {
      const previous = { liked, likeCount };
      setLiked(next);
      setLikeCount((count) => Math.max(0, count + (next === liked ? 0 : next ? 1 : -1)));
      return { previous };
    },
    onError: (err, _next, context) => {
      if (context?.previous) {
        setLiked(context.previous.liked);
        setLikeCount(context.previous.likeCount);
      }
      toast(getErrorMessage(err), 'error');
    },
    onSuccess: (res) => {
      setLiked(res.liked);
      setLikeCount(res.likeCount);
      queryClient.setQueryData<RecipeDetail>(['recipe', recipe.slug], (previous) =>
        previous
          ? { ...previous, viewerHasLiked: res.liked, likeCount: res.likeCount }
          : previous,
      );
    },
  });

  function toggleLike() {
    if (status !== 'authenticated') {
      navigate('/login', {
        state: { from: `${location.pathname}${location.search}${location.hash}` },
      });
      return;
    }
    likeMutation.mutate(!liked);
  }

  return (
    <>
    <article className="overflow-hidden rounded-card border border-forest/10 bg-card">
      <div className="flex items-center gap-3 p-4">
        <Link to={`/profile/${recipe.author.username}`} aria-label={`${recipe.author.name}'s profile`}>
          {recipe.author.avatarUrl ? (
            <img
              src={recipe.author.avatarUrl}
              alt=""
              className="h-10 w-10 rounded-full object-cover ring-2 ring-forest/10"
            />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-tint font-semibold text-forest-deep">
              {recipe.author.name.charAt(0).toUpperCase()}
            </span>
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <Link
            to={`/profile/${recipe.author.username}`}
            className="truncate text-sm font-semibold text-ink-deep hover:text-forest-deep"
          >
            {recipe.author.name}
          </Link>
          <p className="truncate text-xs text-muted-grey">
            {recipe.category.name} · {timeAgo(recipe.createdAt)}
          </p>
        </div>
      </div>

      <Link to={`/recipes/${recipe.slug}`} className="block">
        <div className="relative h-64 overflow-hidden bg-tint">
          {recipe.coverImageUrl ? (
            <img
              src={recipe.coverImageUrl}
              alt={recipe.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-200 hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-grey">
              No photo yet
            </div>
          )}
        </div>
      </Link>

      <div className="p-4">
        <div className="flex items-center gap-4 text-sm text-ink-deep">
          <button
            type="button"
            aria-label={liked ? 'Unlike recipe' : 'Like recipe'}
            aria-pressed={liked}
            aria-busy={likeMutation.isPending}
            disabled={status === 'loading' || likeMutation.isPending}
            onClick={toggleLike}
            className="flex cursor-pointer items-center gap-1.5 disabled:cursor-wait disabled:opacity-60"
          >
            <Heart
              className={`h-5 w-5 ${liked ? 'fill-terracotta text-terracotta' : ''}`}
              aria-hidden
            />
            {likeCount}
          </button>
          <Link
            to={`/recipes/${recipe.slug}#reviews`}
            className="flex items-center gap-1.5 text-muted-grey hover:text-ink-deep"
          >
            <MessageCircle className="h-5 w-5" aria-hidden />
            {recipe.commentCount}
          </Link>
          <button
            type="button"
            aria-label="Share recipe"
            onClick={() => setShareOpen(true)}
            className="flex cursor-pointer items-center gap-1.5 text-muted-grey hover:text-ink-deep"
          >
            <Share2 className="h-5 w-5" aria-hidden />
            Share
          </button>
        </div>

        <p className="mt-3 text-sm text-muted-grey">
          <span className="font-semibold text-ink-deep">{likeCount} like{likeCount === 1 ? '' : 's'}</span>
        </p>

        <p className="mt-1 leading-relaxed">
          <Link to={`/recipes/${recipe.slug}`} className="font-semibold text-ink-deep hover:text-forest-deep">
            {recipe.title}
          </Link>
          {recipe.description && (
            <span className="text-muted-grey"> — {recipe.description}</span>
          )}
        </p>

        <Link
          to={`/recipes/${recipe.slug}#reviews`}
          className="mt-2 inline-block text-sm text-muted-grey hover:text-forest-deep"
        >
          View all {recipe.commentCount} comment{recipe.commentCount === 1 ? '' : 's'}
        </Link>
      </div>
    </article>
    {shareOpen && (
      <ShareRecipeModal
        open={shareOpen}
        title={recipe.title}
        url={shareUrl}
        onClose={() => setShareOpen(false)}
      />
    )}
    </>
  );
}

type Tab = 'following' | 'discover';

export function CommunityPage() {
  const status = useAuth((s) => s.status);
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('following');

  const feedQuery = useInfiniteQuery({
    queryKey: ['feed', 'following'],
    queryFn: ({ pageParam }) => listFollowingFeed(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    enabled: status === 'authenticated' && tab === 'following',
  });

  const discoverQuery = useInfiniteQuery({
    queryKey: ['recipes', 'discover'],
    queryFn: ({ pageParam }) => fetchRecipes({ page: pageParam, limit: 12, sort: 'newest' }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    enabled: tab === 'discover',
  });

  const popularQuery = useQuery({
    queryKey: ['popular-cooks'],
    queryFn: fetchPopularCooks,
  });

  const feed = feedQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const discover = discoverQuery.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Community"
        title={
          <>
            From kitchens <span className="italic text-accent-green">like yours</span>
          </>
        }
        description="Follow cooks you love, see what they're making, and share your own creations."
        crumbs={[{ label: 'Community' }]}
      />
      <div className="container-page section">
      {/* Tab pills */}
      <div className="mt-6 inline-flex rounded-full border border-forest/10 bg-card p-1">
        {(['following', 'discover'] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            aria-pressed={tab === value}
            className={`cursor-pointer rounded-full px-5 py-2 text-sm font-semibold capitalize transition-colors ${
              tab === value ? 'bg-forest-deep text-white' : 'text-muted-grey hover:text-ink-deep'
            }`}
          >
            {value}
          </button>
        ))}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {tab === 'following' ? (
            status === 'loading' ? (
              <div className="space-y-6">
                <Skeleton className="h-72 w-full rounded-card" />
                <Skeleton className="h-72 w-full rounded-card" />
              </div>
            ) : status === 'anonymous' ? (
              <EmptyState
                icon={<Users className="h-12 w-12" />}
                title="Follow cooks to build your feed"
                description="Likes, comments and new recipes from people you follow land here. Log in to get started, or browse Discover."
                actionLabel="Log in"
                onAction={() => navigate('/login')}
              />
            ) : feedQuery.isLoading ? (
              <div className="space-y-6">
                <Skeleton className="h-72 w-full rounded-card" />
                <Skeleton className="h-72 w-full rounded-card" />
              </div>
            ) : feed.length === 0 ? (
              <EmptyState
                icon={<Users className="h-12 w-12" />}
                title="Follow cooks to build your feed"
                description="You're not following anyone yet — head to Discover to find cooks you like."
                actionLabel="Discover cooks"
                onAction={() => setTab('discover')}
              />
            ) : (
              <>
                <div className="space-y-6">
                  {feed.map((recipe) => (
                    <FeedCard key={recipe.id} recipe={recipe} />
                  ))}
                </div>
                {feedQuery.hasNextPage && (
                  <div className="mt-6 text-center">
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={feedQuery.isFetchingNextPage}
                      onClick={() => void feedQuery.fetchNextPage()}
                    >
                      Load more
                    </Button>
                  </div>
                )}
              </>
            )
          ) : discoverQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <RecipeCardSkeleton key={i} />
              ))}
            </div>
          ) : discover.length === 0 ? (
            <EmptyState
              title="Nothing published yet"
              description="Recipes shared by the community will show up here."
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                {discover.map((recipe) => (
                  <RecipeCard key={recipe.id} recipe={toCardData(recipe)} />
                ))}
              </div>
              {discoverQuery.hasNextPage && (
                <div className="mt-6 text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={discoverQuery.isFetchingNextPage}
                    onClick={() => void discoverQuery.fetchNextPage()}
                  >
                    Load more
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Popular cooks sidebar */}
        <aside className="lg:sticky lg:top-24 lg:h-fit">
          <div className="rounded-panel border border-forest/10 bg-card p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-forest-deep">
              Popular cooks
            </p>
            {popularQuery.isLoading ? (
              <div className="mt-4 space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : (popularQuery.data ?? []).length === 0 ? (
              <p className="mt-4 text-sm text-muted-grey">No cooks to show yet.</p>
            ) : (
              <ul className="mt-4 space-y-4">
                {(popularQuery.data ?? []).map((cook) => (
                  <li key={cook.id} className="flex items-center gap-3">
                    <Link
                      to={`/profile/${cook.username}`}
                      aria-label={`${cook.name}'s profile`}
                      className="shrink-0"
                    >
                      {cook.avatarUrl ? (
                        <img
                          src={cook.avatarUrl}
                          alt=""
                          className="h-10 w-10 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-tint font-semibold text-forest-deep">
                          {cook.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/profile/${cook.username}`}
                        className="block truncate text-sm font-semibold text-ink-deep hover:text-forest-deep"
                      >
                        {cook.name}
                      </Link>
                      <p className="truncate text-xs text-muted-grey">
                        {cook.recipesCount} recipe{cook.recipesCount === 1 ? '' : 's'} ·{' '}
                        {cook.followersCount} follower{cook.followersCount === 1 ? '' : 's'}
                      </p>
                    </div>
                    <FollowButton userId={cook.id} initialFollowing={cook.isFollowing} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
      </div>
    </>
  );
}
