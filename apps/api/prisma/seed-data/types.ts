/** Shared shape for the typed Indian recipe seed sets (Breakfast / Lunch / Dinner). */
export type SeedIngredient = [name: string, quantity: number, unit: string, optional: 0 | 1];

export interface SeedRecipe {
  id: string;
  user: 'demo_chef' | 'demo_baker' | 'demo_grill';
  title: string;
  slug: string;
  category: 'Breakfast' | 'Lunch' | 'Dinner';
  cuisine: string;
  isVeg: 0 | 1;
  prep: number;
  cook: number;
  servings: number;
  cover: string;
  description: string;
  ingredients: SeedIngredient[];
  steps: string[];
  kcal: number;
  protein: number;
}
