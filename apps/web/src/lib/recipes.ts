import type { RecipeCardData } from '../components/ui/RecipeCard';
import { api } from './api';

export type Visibility = 'PUBLIC' | 'PRIVATE';

export interface RecipeAuthor {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
}

export interface NamedRef {
  name: string;
  slug: string;
}

export interface RecipeSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  prepTimeMin: number;
  cookTimeMin: number;
  servings: number;
  isVeg: boolean;
  likeCount: number;
  commentCount: number;
  ratingAvg: number;
  ratingCount: number;
  visibility: Visibility;
  createdAt: string;
  author: RecipeAuthor;
  category: NamedRef;
  cuisine: NamedRef;
}

export interface RecipeIngredientRow {
  id: string;
  ingredientId: string;
  name: string;
  quantity: number;
  unit: string;
  isOptional: boolean;
  isStaple: boolean;
  position: number;
}

export interface RecipeInstructionRow {
  stepNumber: number;
  text: string;
  imageUrl: string | null;
}

export interface RecipeDetail extends RecipeSummary {
  updatedAt: string;
  ingredients: RecipeIngredientRow[];
  instructions: RecipeInstructionRow[];
  isOwner: boolean;
  isFollowingAuthor?: boolean;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Page<T> {
  items: T[];
  meta: PageMeta;
}

export interface NamedId {
  id: string;
  name: string;
  slug: string;
}

export interface Catalog {
  categories: NamedId[];
  cuisines: NamedId[];
  stats: { recipeCount: number; avgPrepTimeMin: number; cuisineCount: number };
}

export interface IngredientSuggestion {
  id: string;
  name: string;
  isVeg: boolean;
  isStaple: boolean;
}

export interface PopularCook {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  recipesCount: number;
  followersCount: number;
}

/** Maps the API summary shape onto the RecipeCard component's data shape. */
export function toCardData(recipe: RecipeSummary): RecipeCardData {
  return {
    id: recipe.id,
    slug: recipe.slug,
    title: recipe.title,
    category: recipe.category.name,
    imageUrl: recipe.coverImageUrl ?? undefined,
    totalMin: recipe.prepTimeMin + recipe.cookTimeMin,
    servings: recipe.servings,
    authorName: recipe.author.name,
    authorAvatar: recipe.author.avatarUrl ?? undefined,
    rating: recipe.ratingCount > 0 ? recipe.ratingAvg : undefined,
    ratingCount: recipe.ratingCount,
    isVeg: recipe.isVeg,
    isPrivate: recipe.visibility === 'PRIVATE',
  };
}

export async function fetchCatalog(): Promise<Catalog> {
  return (await api.get<Catalog>('/catalog')).data;
}

export async function fetchRecipes(params: {
  page?: number;
  limit?: number;
  sort?: 'newest' | 'popular' | 'rating';
} = {}): Promise<Page<RecipeSummary>> {
  const res = await api.get<Page<RecipeSummary>>('/recipes', { params });
  return res.data;
}

export async function fetchRecipe(idOrSlug: string): Promise<RecipeDetail> {
  return (await api.get<RecipeDetail>(`/recipes/${encodeURIComponent(idOrSlug)}`)).data;
}

export async function searchIngredients(q: string): Promise<IngredientSuggestion[]> {
  return (await api.get<IngredientSuggestion[]>('/ingredients', { params: { q } })).data;
}

export async function fetchPopularCooks(): Promise<PopularCook[]> {
  return (await api.get<PopularCook[]>('/users/popular')).data;
}
