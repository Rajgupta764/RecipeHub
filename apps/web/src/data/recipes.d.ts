export interface StaticRecipe {
  title: string;
  slug: string;
  image: string;
  time: number;
  kcal: number;
  protein: number;
  cuisine: string;
  diet: string;
  difficulty: string;
  servings: number;
  rating: number;
  demo?: boolean;
  ingredients: string[];
  steps: string[];
}

export declare const STATIC_RECIPES: StaticRecipe[];

export declare function relatedRecipes(currentSlug: string, limit?: number): StaticRecipe[];
