import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChefHat, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { RecipeCard } from '../../components/ui/RecipeCard';
import { RecipeCardSkeleton } from '../../components/ui/Skeleton';
import { api, getErrorMessage } from '../../lib/api';
import { toCardData, type Page, type RecipeSummary } from '../../lib/recipes';

export function MyRecipesPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const myQuery = useQuery({
    queryKey: ['my-recipes'],
    queryFn: async () =>
      (await api.get<Page<RecipeSummary>>('/users/me/recipes', {
        params: { includePrivate: 'true', limit: 50 },
      })).data,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/recipes/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-recipes'] });
      queryClient.invalidateQueries({ queryKey: ['recipes'] });
      setPendingDelete(null);
      setError(null);
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const items = myQuery.data?.items ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Your kitchen"
        title="My recipes"
        description="Public and private drafts you've published."
      >
        <Link to="/create" className="mt-6 inline-block">
          <Button variant="light">
            <Plus className="h-4 w-4" aria-hidden /> New recipe
          </Button>
        </Link>
      </PageHeader>

      <div className="container-page pb-16 pt-10">
      {error && (
        <p role="alert" className="mt-6 rounded-xl bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
          {error}
        </p>
      )}

      <div className="mt-8">
        {myQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <RecipeCardSkeleton key={i} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ChefHat className="h-12 w-12" />}
            title="No recipes yet"
            description="Your published recipes will show up here — private ones stay visible only to you."
            actionLabel="Create your first recipe"
            onAction={() => navigate('/create')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((recipe) => (
              <div key={recipe.id} className="relative">
                <RecipeCard recipe={toCardData(recipe)} />
                <div className="absolute right-3 top-3 z-10 flex gap-1.5">
                  <Link
                    to={`/recipes/${recipe.slug}/edit`}
                    aria-label={`Edit ${recipe.title}`}
                    className="rounded-full bg-card/95 p-2 text-ink-deep shadow-soft hover:bg-tint"
                  >
                    <Pencil className="h-4 w-4" aria-hidden />
                  </Link>
                  <button
                    type="button"
                    aria-label={`Delete ${recipe.title}`}
                    onClick={() => setPendingDelete(recipe.id)}
                    className="cursor-pointer rounded-full bg-card/95 p-2 text-terracotta shadow-soft hover:bg-tint"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>

                {pendingDelete === recipe.id && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-card bg-ink/70 p-6 text-center">
                    <p className="text-sm font-semibold text-cream">Delete this recipe?</p>
                    <p className="text-xs text-cream/80">It disappears from Discover too.</p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="accent"
                        loading={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(recipe.id)}
                      >
                        Delete
                      </Button>
                      <Button size="sm" variant="light" onClick={() => setPendingDelete(null)}>
                        Keep
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {myQuery.data && myQuery.data.meta.total > items.length && (
        <p className="mt-6 text-sm text-muted-grey">
          Showing {items.length} of {myQuery.data.meta.total}.
        </p>
      )}
      </div>
    </>
  );
}
