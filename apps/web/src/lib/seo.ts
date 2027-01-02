import { API_ORIGIN } from './api';

export const SITE_URL = (
  import.meta.env.VITE_SITE_URL ?? 'https://recipe-hub-bice.vercel.app'
).replace(/\/+$/, '');
export const SITE_NAME = 'RecipeHub';
export const DEFAULT_TITLE = 'RecipeHub — Easy Recipes, Meal Planning & Cloud Kitchens';
export const DEFAULT_DESCRIPTION =
  'Discover easy recipes, cook with ingredients you already have, plan weekly meals and order from trusted home cloud kitchens — all on RecipeHub.';
export const DEFAULT_IMAGE_ALT = 'RecipeHub — Cook with what you have.';

export type SeoType = 'website' | 'article';

export interface PageSeo {
  title: string;
  description: string;
  path?: string;
  image?: string | null;
  imageAlt?: string;
  type?: SeoType;
  noIndex?: boolean;
}

export interface RouteSeoConfig {
  title: string;
  description: string;
  noIndex?: boolean;
}

export function normalizePathname(pathname: string): string {
  const pathOnly = pathname.split(/[?#]/, 1)[0] || '/';
  const withLeadingSlash = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
  return withLeadingSlash.length > 1 ? withLeadingSlash.replace(/\/+$/, '') : '/';
}

export function canonicalUrl(path: string, origin: string = SITE_URL): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanPath = normalizePathname(path);
  return `${cleanOrigin}${cleanPath === '/' ? '/' : cleanPath}`;
}

export function absoluteUrl(value: string, origin: string = SITE_URL): string {
  if (/^https?:\/\//i.test(value)) return value;
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}${value.startsWith('/') ? '' : '/'}${value}`;
}

export function shareImageUrl(image?: string | null): string {
  if (!image) return absoluteUrl('/og-image.png');
  if (/^https?:\/\//i.test(image)) return image;
  if (image.startsWith('/uploads/')) {
    const origin =
      API_ORIGIN || (typeof window !== 'undefined' ? window.location.origin : SITE_URL);
    return absoluteUrl(image, origin);
  }
  return absoluteUrl(image);
}

export function truncateText(text: string, maxLength = 158): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength - 1).replace(/[\s.,;:!?-]+$/, '');
  return `${sliced}…`;
}

export interface RecipeSeoInput {
  title: string;
  description: string;
  slug: string;
  coverImageUrl?: string | null;
  authorName: string;
  authorUsername: string;
  createdAt: string;
  updatedAt?: string;
  prepTimeMin: number;
  cookTimeMin: number;
  servings: number;
  categoryName: string;
  cuisineName: string;
  isVeg: boolean;
  ingredients: string[];
  instructions: string[];
  ratingAvg: number;
  ratingCount: number;
}

export function recipeJsonLd(input: RecipeSeoInput): Record<string, unknown> {
  const url = canonicalUrl(`/recipes/${encodeURIComponent(input.slug)}`);
  const image = input.coverImageUrl ? shareImageUrl(input.coverImageUrl) : null;
  const ingredients = input.ingredients.map((item) => item.trim()).filter(Boolean);
  const instructions = input.instructions.map((item) => item.trim()).filter(Boolean);

  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: input.title,
    description: truncateText(input.description, 300),
    url,
    mainEntityOfPage: url,
    datePublished: input.createdAt,
    dateModified: input.updatedAt ?? input.createdAt,
    author: {
      '@type': 'Person',
      name: input.authorName,
      url: canonicalUrl(`/profile/${encodeURIComponent(input.authorUsername)}`),
    },
    ...(image ? { image: [image] } : {}),
    recipeCategory: input.categoryName,
    recipeCuisine: input.cuisineName,
    prepTime: `PT${Math.max(0, input.prepTimeMin)}M`,
    cookTime: `PT${Math.max(0, input.cookTimeMin)}M`,
    totalTime: `PT${Math.max(0, input.prepTimeMin + input.cookTimeMin)}M`,
    recipeYield: `${input.servings} servings`,
    recipeIngredient: ingredients,
    recipeInstructions: instructions.map((text, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      text,
    })),
    ...(input.isVeg ? { suitableForDiet: 'https://schema.org/VegetarianDiet' } : {}),
    ...(input.ratingCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: input.ratingAvg,
            ratingCount: input.ratingCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };
}

export const NOT_FOUND_SEO: RouteSeoConfig = {
  title: 'Page Not Found | RecipeHub',
  description:
    'The page you were looking for could not be found. Explore recipes, meal plans and home cloud kitchens on RecipeHub.',
  noIndex: true,
};

const STATIC_ROUTE_SEO: Record<string, RouteSeoConfig> = {
  '/': {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  '/recipes': {
    title: 'Easy Recipes for Every Meal | RecipeHub',
    description:
      'Browse easy recipes for breakfast, lunch, dinner and snacks. Filter by cuisine, cook time and diet, then cook with what you have.',
  },
  '/search': {
    title: 'Cook With What You Have — Ingredient Search | RecipeHub',
    description:
      'Tell RecipeHub what is in your kitchen and get recipe matches with missing ingredients, cook time and filters for veg, cuisine and category.',
  },
  '/ai': {
    title: 'AI Kitchen Assistant — Recipe Ideas & Help | RecipeHub',
    description:
      'Ask the RecipeHub AI kitchen assistant for recipe ideas, ingredient substitutions and meal inspiration tailored to what you have.',
  },
  '/kitchens': {
    title: 'Home Cloud Kitchens — Order Fresh Homemade Food | RecipeHub',
    description:
      'Discover home cloud kitchens, browse their menus and order fresh homemade food from local cooks on RecipeHub.',
  },
  '/community': {
    title: 'Community — Cook, Share & Get Inspired | RecipeHub',
    description:
      'See what home cooks are making, like and save recipes, and share your own kitchen wins with the RecipeHub community.',
  },
  '/about': {
    title: 'About RecipeHub — Our Story & Mission',
    description:
      'Learn how RecipeHub helps home cooks discover easy recipes, plan meals and support home cloud kitchens.',
  },
  '/contact': {
    title: 'Contact RecipeHub — Support & Feedback',
    description:
      'Get in touch with the RecipeHub team for support, feedback, partnerships or questions about your account.',
  },
  '/privacy': {
    title: 'Privacy Policy | RecipeHub',
    description:
      'Read how RecipeHub collects, uses and protects your personal information across recipes, meal planning and kitchen orders.',
  },
  '/terms': {
    title: 'Terms of Service | RecipeHub',
    description:
      'Read the terms that govern your use of RecipeHub, including recipes, community features and home cloud kitchen orders.',
  },
  '/login': {
    title: 'Log In | RecipeHub',
    description:
      'Log in to RecipeHub to save recipes, plan meals, follow cooks and manage your home cloud kitchen.',
    noIndex: true,
  },
  '/register': {
    title: 'Create Your Free Account | RecipeHub',
    description:
      'Join RecipeHub free to save recipes, plan weekly meals, share your cooking and order from home cloud kitchens.',
    noIndex: true,
  },
  '/forgot-password': {
    title: 'Forgot Password | RecipeHub',
    description: 'Reset the password for your RecipeHub account.',
    noIndex: true,
  },
  '/reset-password': {
    title: 'Reset Password | RecipeHub',
    description: 'Choose a new password for your RecipeHub account.',
    noIndex: true,
  },
  '/verify-email': {
    title: 'Verify Your Email | RecipeHub',
    description: 'Verify your email address to finish securing your RecipeHub account.',
    noIndex: true,
  },
  '/confirm-email-change': {
    title: 'Confirm Email Change | RecipeHub',
    description: 'Confirm a new email address for your RecipeHub account.',
    noIndex: true,
  },
  '/orders': {
    title: 'My Orders | RecipeHub',
    description: 'Track your RecipeHub kitchen orders, view receipts and reorder favourites.',
    noIndex: true,
  },
  '/kitchen': {
    title: 'Kitchen Dashboard | RecipeHub',
    description: 'Manage your home cloud kitchen, menu and incoming orders on RecipeHub.',
    noIndex: true,
  },
  '/addresses': {
    title: 'Saved Addresses | RecipeHub',
    description: 'Manage your delivery addresses for RecipeHub kitchen orders.',
    noIndex: true,
  },
  '/admin': {
    title: 'Admin Dashboard | RecipeHub',
    description: 'Review kitchens, recipes and reports on RecipeHub.',
    noIndex: true,
  },
  '/create': {
    title: 'Share a Recipe | RecipeHub',
    description: 'Create and publish your own recipe on RecipeHub.',
    noIndex: true,
  },
  '/my-recipes': {
    title: 'My Recipes | RecipeHub',
    description: 'Manage the recipes you have shared on RecipeHub.',
    noIndex: true,
  },
  '/planner': {
    title: 'Meal Planner | RecipeHub',
    description: 'Plan your week of meals and build a grocery list on RecipeHub.',
    noIndex: true,
  },
};

const PRIVATE_ROUTE_PATTERNS: Array<{ pattern: RegExp; seo: RouteSeoConfig }> = [
  {
    pattern: /^\/orders\/[^/]+$/,
    seo: {
      title: 'Order Details | RecipeHub',
      description: 'View the status, items and updates for your RecipeHub kitchen order.',
      noIndex: true,
    },
  },
  {
    pattern: /^\/recipes\/[^/]+\/edit$/,
    seo: {
      title: 'Edit Recipe | RecipeHub',
      description: 'Update your recipe details, ingredients and instructions on RecipeHub.',
      noIndex: true,
    },
  },
];

const DYNAMIC_PUBLIC_ROUTE_PATTERNS = [
  /^\/recipes\/[^/]+$/,
  /^\/kitchens\/[^/]+$/,
  /^\/profile\/[^/]+$/,
];

export function isDynamicPublicSeoPath(pathname: string): boolean {
  const clean = normalizePathname(pathname);
  return DYNAMIC_PUBLIC_ROUTE_PATTERNS.some((pattern) => pattern.test(clean));
}

export function getStaticRouteSeo(pathname: string): RouteSeoConfig | null {
  const clean = normalizePathname(pathname);
  const exact = STATIC_ROUTE_SEO[clean];
  if (exact) return exact;
  for (const rule of PRIVATE_ROUTE_PATTERNS) {
    if (rule.pattern.test(clean)) return rule.seo;
  }
  if (isDynamicPublicSeoPath(clean)) return null;
  return NOT_FOUND_SEO;
}
