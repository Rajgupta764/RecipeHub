import { useParams, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { fetchRecipe } from '../../lib/recipes';
import { RecipeForm } from './RecipeForm';

export function CreateRecipePage() {
  return (
    <>
      <PageHeader
        eyebrow="Share with the community"
        title="New recipe"
        description="Write it up once — ingredients, steps and a cover photo — and it lands on Discover for everyone (or just for you, if you keep it private)."
      />
      <div className="container-page pb-16 pt-10">
        <div className="max-w-3xl">
          <RecipeForm />
        </div>
      </div>
    </>
  );
}

export function EditRecipePage() {
  const { slug } = useParams<{ slug: string }>();

  const detailQuery = useQuery({
    queryKey: ['recipe', slug],
    queryFn: () => fetchRecipe(slug!),
    enabled: !!slug,
  });

  if (detailQuery.isLoading) {
    return (
      <div className="container-page section space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full max-w-3xl rounded-panel" />
      </div>
    );
  }

  const recipe = detailQuery.data;

  if (detailQuery.isError || !recipe) {
    return (
      <div className="container-page section">
        <EmptyState
          title="Recipe not found"
          description="It may have been removed, or the link is wrong."
        />
      </div>
    );
  }

  if (!recipe.isOwner) {
    return <Navigate to={`/recipes/${recipe.slug}`} replace />;
  }

  return (
    <>
      <PageHeader eyebrow="Editing" title={recipe.title} />
      <div className="container-page pb-16 pt-10">
        <div className="max-w-3xl">
          <RecipeForm key={recipe.id} initial={recipe} />
        </div>
      </div>
    </>
  );
}
