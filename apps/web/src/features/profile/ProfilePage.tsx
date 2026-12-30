import { zodResolver } from '@hookform/resolvers/zod';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Pencil, UserPlus, UserRound, UserCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../auth/authStore';
import { AccountSettings } from './AccountSettings';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { RecipeCard } from '../../components/ui/RecipeCard';
import { RecipeCardSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { TextField } from '../../components/ui/TextField';
import { usePageMeta } from '../../hooks/usePageMeta';
import { api, getErrorMessage } from '../../lib/api';
import { fetchUserRecipes, toCardData } from '../../lib/recipes';
import { truncateText } from '../../lib/seo';
import { listFavorites, listUserAttempts } from '../../lib/social';

interface ProfileView {
  id: string;
  name: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  interests: string[];
  createdAt: string;
  followersCount: number;
  followingCount: number;
  recipesCount: number;
  email?: string;
  isFollowing?: boolean;
}

const editSchema = z.object({
  name: z.string().min(2, 'At least 2 characters').max(50),
  bio: z.string().max(500, 'Max 500 characters').optional(),
  interests: z.string().optional(),
});

type EditValues = z.infer<typeof editSchema>;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="text-center">
      <p className="font-heading text-2xl font-semibold text-cream">{value}</p>
      <p className="text-xs font-semibold uppercase tracking-wide text-cream/60">{label}</p>
    </div>
  );
}

function CardGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <RecipeCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** DESIGN §5.6 tab 1 — the cook's public recipes. */
function ProfileRecipes({ username }: { username: string }) {
  const query = useQuery({
    queryKey: ['profile-recipes', username],
    queryFn: () => fetchUserRecipes(username, { limit: 20 }),
  });

  if (query.isLoading) return <CardGridSkeleton />;
  const items = query.data?.items ?? [];
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-forest/10 px-4 py-10 text-center text-sm text-muted-grey">
        No public recipes yet.
      </p>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((recipe) => (
        <RecipeCard key={recipe.id} recipe={toCardData(recipe)} />
      ))}
    </div>
  );
}

/** Owner-only "Saved" tab — favorites from /users/me/favorites. */
function SavedRecipes() {
  const query = useInfiniteQuery({
    queryKey: ['favorites'],
    queryFn: ({ pageParam }) => listFavorites(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  if (query.isLoading) return <CardGridSkeleton />;
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-forest/10 px-4 py-10 text-center text-sm text-muted-grey">
        Nothing saved yet — tap the bookmark on any recipe to keep it here.
      </p>
    );
  }
  return (
    <>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((recipe) => (
          <RecipeCard key={recipe.id} recipe={toCardData(recipe)} />
        ))}
      </div>
      {query.hasNextPage && (
        <div className="mt-6 text-center">
          <Button
            variant="ghost"
            size="sm"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            Load more
          </Button>
        </div>
      )}
    </>
  );
}

/** Visitor "Attempts" tab — this cook's cooked-attempt photos. */
function UserAttempts({ username }: { username: string }) {
  const query = useQuery({
    queryKey: ['user-attempts', username],
    queryFn: () => listUserAttempts(username),
  });

  if (query.isLoading) {
    return (
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="aspect-square w-full rounded-xl" />
        ))}
      </div>
    );
  }
  const items = query.data?.items ?? [];
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-forest/10 px-4 py-10 text-center text-sm text-muted-grey">
        No attempts shared yet.
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((attempt) => (
        <li key={attempt.id} className="overflow-hidden rounded-xl border border-forest/10 bg-card">
          <div className="aspect-square overflow-hidden bg-tint">
            <img
              src={attempt.imageUrl}
              alt={`Attempt by ${attempt.author.name}`}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="p-3">
            {attempt.recipe ? (
              <Link
                to={`/recipes/${attempt.recipe.slug}`}
                className="block truncate text-sm font-semibold text-ink-deep hover:text-forest-deep"
              >
                {attempt.recipe.title}
              </Link>
            ) : (
              <p className="text-sm font-semibold text-ink-deep">Cooked attempt</p>
            )}
            <p className="mt-0.5 text-xs text-muted-grey">
              {new Date(attempt.createdAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </p>
            {attempt.note && (
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-grey">{attempt.note}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const authUser = useAuth((s) => s.user);
  const status = useAuth((s) => s.status);
  const setUser = useAuth((s) => s.setUser);
  const queryClient = useQueryClient();

  const isOwner = authUser?.username === username;
  const [editing, setEditing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tab, setTab] = useState<'recipes' | 'saved' | 'attempts' | 'security'>('recipes');
  const [lastUsername, setLastUsername] = useState(username);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset the active tab when navigating between profiles (render-time adjust).
  if (username !== lastUsername) {
    setLastUsername(username);
    setTab('recipes');
  }

  const profileQuery = useQuery({
    queryKey: ['profile', username],
    queryFn: async () => (await api.get<ProfileView>(`/users/${username}`)).data,
    enabled: !!username,
  });

  const profile = profileQuery.data;

  usePageMeta({
    title: profile
      ? `${profile.name} (@${profile.username}) | RecipeHub`
      : 'Cook Profile | RecipeHub',
    description: profile
      ? truncateText(
          profile.bio ||
            `Explore ${profile.name}'s recipes on RecipeHub — ${profile.recipesCount} shared recipe${profile.recipesCount === 1 ? '' : 's'}, cooking attempts and kitchen favourites.`,
        )
      : 'Explore recipes shared by home cooks on RecipeHub.',
    path: `/profile/${username ?? ''}`,
    image: profile?.avatarUrl ?? undefined,
    imageAlt: profile ? `${profile.name} — RecipeHub` : undefined,
    noIndex: profileQuery.isError || !profile,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EditValues>({ resolver: zodResolver(editSchema) });

  useEffect(() => {
    if (profile && editing) {
      reset({
        name: profile.name,
        bio: profile.bio ?? '',
        interests: profile.interests.join(', '),
      });
    }
  }, [profile, editing, reset]);

  const saveProfile = useMutation({
    mutationFn: async (values: EditValues) => {
      const res = await api.patch<ProfileView>('/users/me', {
        name: values.name,
        bio: values.bio ?? '',
        interests: (values.interests ?? '')
          .split(',')
          .map((i) => i.trim())
          .filter(Boolean),
      });
      return res.data;
    },
    onSuccess: (updated) => {
      if (authUser) {
        setUser({
          ...authUser,
          name: updated.name,
          username: updated.username,
          bio: updated.bio,
          avatarUrl: updated.avatarUrl,
          interests: updated.interests,
        });
      }
      queryClient.setQueryData(['profile', username], (old: ProfileView | undefined) =>
        old ? { ...old, ...updated, email: old.email } : old,
      );
      setEditing(false);
      setActionError(null);
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  const followMutation = useMutation({
    mutationFn: async (following: boolean) => {
      const res = following
        ? await api.post<{ following: boolean; followersCount: number }>(
            `/users/${profile?.id}/follow`,
          )
        : await api.delete<{ following: boolean; followersCount: number }>(
            `/users/${profile?.id}/follow`,
          );
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['profile', username], (old: ProfileView | undefined) =>
        old ? { ...old, followersCount: data.followersCount, isFollowing: data.following } : old,
      );
      setActionError(null);
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  const avatarMutation = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post<{ avatarUrl: string }>('/users/me/avatar', form);
      return res.data.avatarUrl;
    },
    onSuccess: (avatarUrl) => {
      if (authUser) setUser({ ...authUser, avatarUrl });
      queryClient.setQueryData(['profile', username], (old: ProfileView | undefined) =>
        old ? { ...old, avatarUrl } : old,
      );
      setActionError(null);
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  if (profileQuery.isLoading) {
    return (
      <div className="container-page section">
        <Skeleton className="h-56 w-full rounded-panel" />
      </div>
    );
  }

  if (profileQuery.isError || !profile) {
    return (
      <div className="container-page section">
        <EmptyState
          icon={<UserRound className="h-12 w-12" />}
          title="Profile not found"
          description="This cook may have changed their username."
        />
        <div className="mt-6 text-center">
          <Link to="/" className="text-sm font-semibold text-forest-deep hover:underline">
            Back to Discover
          </Link>
        </div>
      </div>
    );
  }

  const joined = new Date(profile.createdAt).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  return (
    <>
      {/* Dark profile banner — DESIGN §5.6 */}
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
          src="/ingredients/leaf.png"
          alt=""
          aria-hidden
          className="animate-float-slow absolute -left-4 bottom-6 z-0 hidden w-24 opacity-60 blur-[2px] lg:block"
        />

        <div className="container-page relative z-10 pb-8 pt-12 lg:pt-16">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
            <div className="relative shrink-0">
              <div className="h-28 w-28 overflow-hidden rounded-full ring-4 ring-white/20">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={`${profile.name}'s avatar`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-white/10 font-heading text-3xl text-cream">
                    {initials(profile.name)}
                  </span>
                )}
              </div>
              {isOwner && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) avatarMutation.mutate(file);
                      event.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    aria-label="Change photo"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute -bottom-1 -right-1 cursor-pointer rounded-full border border-white/20 bg-white/10 p-2 text-cream shadow-soft hover:bg-white/20"
                  >
                    <Camera className="h-4 w-4" aria-hidden />
                  </button>
                </>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="font-heading text-3xl font-semibold text-cream lg:text-4xl">
                    {profile.name}
                  </h1>
                  <p className="mt-0.5 text-cream/60">@{profile.username}</p>
                </div>
                <div className="flex gap-2">
                  {isOwner ? (
                    <Button
                      size="sm"
                      variant={editing ? 'ghost' : 'light'}
                      className={editing ? 'text-cream hover:bg-white/10' : undefined}
                      onClick={() => setEditing((v) => !v)}
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                      {editing ? 'Cancel' : 'Edit profile'}
                    </Button>
                  ) : status === 'authenticated' ? (
                    <Button
                      size="sm"
                      variant={profile.isFollowing ? 'light' : 'primary'}
                      loading={followMutation.isPending}
                      onClick={() => followMutation.mutate(!profile.isFollowing)}
                    >
                      {profile.isFollowing ? (
                        <>
                          <UserCheck className="h-4 w-4" aria-hidden /> Following
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-4 w-4" aria-hidden /> Follow
                        </>
                      )}
                    </Button>
                  ) : (
                    <Link to="/login">
                      <Button size="sm" variant="light">
                        <UserPlus className="h-4 w-4" aria-hidden /> Follow
                      </Button>
                    </Link>
                  )}
                </div>
              </div>

              {profile.bio && (
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-cream/75">{profile.bio}</p>
              )}

              <div className="mt-5 flex max-w-sm items-center justify-between border-t border-white/15 pt-4">
                <Stat value={profile.recipesCount} label="Recipes" />
                <Stat value={profile.followersCount} label="Followers" />
                <Stat value={profile.followingCount} label="Following" />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-cream/50">
                <span>Joined {joined}</span>
                {profile.email && <span>· {profile.email}</span>}
              </div>
            </div>
          </div>

          {profile.interests.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {profile.interests.map((interest) => (
                <span
                  key={interest}
                  className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-sm font-medium text-cream"
                >
                  {interest}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="container-page pb-16 pt-8">
        <div className="max-w-3xl">
        {actionError && (
          <p role="alert" className="mt-4 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
            {actionError}
          </p>
        )}

        {isOwner && editing && (
          <form
            onSubmit={handleSubmit((values) => saveProfile.mutate(values))}
            noValidate
            className="mt-6 rounded-panel border border-forest/10 bg-card p-6 shadow-soft"
          >
            <h2 className="font-heading text-xl font-semibold text-ink-deep">Edit profile</h2>
            <div className="mt-5 space-y-4">
              <TextField
                label="Display name"
                error={errors.name?.message}
                {...register('name')}
              />
              <div>
                <label htmlFor="bio" className="block text-sm font-semibold text-ink-deep">
                  Bio
                </label>
                <textarea
                  id="bio"
                  rows={3}
                  placeholder="Home cook, chilli enthusiast, pasta believer…"
                  aria-invalid={errors.bio ? true : undefined}
                  className={`mt-1.5 w-full rounded-xl border bg-card px-4 py-3 text-base text-ink-deep outline-none transition-shadow placeholder:text-muted-grey/70 focus:ring-2 focus:ring-accent-green ${
                    errors.bio ? 'border-terracotta' : 'border-forest/10'
                  }`}
                  {...register('bio')}
                />
                {errors.bio && (
                  <p className="mt-1.5 text-sm text-terracotta" role="alert">
                    {errors.bio.message}
                  </p>
                )}
              </div>
              <TextField
                label="Cooking interests"
                placeholder="italian, baking, meal-prep"
                hint="Comma-separated — shows as chips on your profile"
                error={errors.interests?.message}
                {...register('interests')}
              />
            </div>
            <div className="mt-6 flex gap-3">
              <Button type="submit" loading={isSubmitting || saveProfile.isPending}>
                Save changes
              </Button>
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Tabs — DESIGN §5.6 */}
      <div className="mt-10">
        <div className="flex gap-6 border-b border-forest/10" role="tablist" aria-label="Profile sections">
          {(isOwner
            ? [
                { key: 'recipes' as const, label: 'Recipes' },
                { key: 'saved' as const, label: 'Saved' },
                { key: 'security' as const, label: 'Account & security' },
              ]
            : [
                { key: 'recipes' as const, label: 'Recipes' },
                { key: 'attempts' as const, label: 'Attempts' },
              ]
          ).map((entry) => {
            const active = entry.key === tab;
            return (
              <button
                key={entry.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(entry.key)}
                className={`-mb-px cursor-pointer border-b-2 px-1 pb-3 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-accent-green text-ink-deep'
                    : 'border-transparent text-muted-grey hover:text-ink-deep'
                }`}
              >
                {entry.label}
              </button>
            );
          })}
        </div>

        <div className="mt-6" role="tabpanel">
          {tab === 'recipes' && username && <ProfileRecipes username={username} />}
          {tab === 'saved' && isOwner && <SavedRecipes />}
          {tab === 'attempts' && username && <UserAttempts username={username} />}
          {tab === 'security' && isOwner && <AccountSettings />}
        </div>
      </div>
      </div>
    </>
  );
}
