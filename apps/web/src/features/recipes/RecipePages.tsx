import { useParams, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { fetchRecipe } from '../../lib/recipes';
import { RecipeForm } from './RecipeForm';

export function CreateRecipePage() {
  return (
    <div className="container-page section">
      <p className="eyebrow">— Share with the community</p>
      <h1 className="mt-2 text-3xl font-semibold lg:text-4xl">New recipe</h1>
      <p className="mt-3 max-w-xl text-muted">
        Write it up once — ingredients, steps and a cover photo — and it lands on Discover for
        everyone (or just for you, if you keep it private).
      </p>
      <div className="mt-8 max-w-3xl">
        <RecipeForm />
      </div>
    </div>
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
    <div className="container-page section">
      <p className="eyebrow">— Editing</p>
      <h1 className="mt-2 text-3xl font-semibold lg:text-4xl">{recipe.title}</h1>
      <div className="mt-8 max-w-3xl">
        <RecipeForm key={recipe.id} initial={recipe} />
      </div>
    </div>
  );
}
