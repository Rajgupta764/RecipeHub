import { describe, expect, it } from 'vitest';
import { API_ORIGIN } from './api';
import {
  NOT_FOUND_SEO,
  absoluteUrl,
  canonicalUrl,
  getStaticRouteSeo,
  isDynamicPublicSeoPath,
  normalizePathname,
  recipeJsonLd,
  shareImageUrl,
  truncateText,
  type RecipeSeoInput,
} from './seo';

describe('SEO URL helpers', () => {
  it('normalizes pathnames, trailing slashes, queries and hashes', () => {
    expect(normalizePathname('/')).toBe('/');
    expect(normalizePathname('')).toBe('/');
    expect(normalizePathname('/recipes/')).toBe('/recipes');
    expect(normalizePathname('/search?q=paneer')).toBe('/search');
    expect(normalizePathname('/recipes/slug#reviews')).toBe('/recipes/slug');
    expect(normalizePathname('about/')).toBe('/about');
  });

  it('builds canonical URLs without query strings or trailing slashes', () => {
    const origin = 'https://example.com/';
    expect(canonicalUrl('/', origin)).toBe('https://example.com/');
    expect(canonicalUrl('/recipes/', origin)).toBe('https://example.com/recipes');
    expect(canonicalUrl('/search?q=paneer', origin)).toBe('https://example.com/search');
    expect(canonicalUrl('/recipes/masala-omelette', origin)).toBe(
      'https://example.com/recipes/masala-omelette',
    );
  });

  it('resolves relative and absolute asset URLs', () => {
    expect(absoluteUrl('/og-image.png', 'https://example.com/')).toBe(
      'https://example.com/og-image.png',
    );
    expect(absoluteUrl('og-image.png', 'https://example.com')).toBe(
      'https://example.com/og-image.png',
    );
    expect(absoluteUrl('https://cdn.example.com/pic.jpg', 'https://example.com')).toBe(
      'https://cdn.example.com/pic.jpg',
    );
  });

  it('falls back to the brand OG image and resolves local uploads against the API', () => {
    expect(shareImageUrl()).toMatch(/\/og-image\.png$/);
    expect(shareImageUrl('https://images.example.com/cover.jpg')).toBe(
      'https://images.example.com/cover.jpg',
    );
    expect(shareImageUrl('/uploads/cover.jpg')).toBe(`${API_ORIGIN}/uploads/cover.jpg`);
    expect(shareImageUrl('/custom.png')).toMatch(/\/custom\.png$/);
  });
});

describe('truncateText', () => {
  it('collapses whitespace and leaves short text untouched', () => {
    expect(truncateText('  Easy   paneer\nrecipe  ')).toBe('Easy paneer recipe');
  });

  it('truncates long text to the limit with an ellipsis and no dangling punctuation', () => {
    const long = 'A '.repeat(120);
    const result = truncateText(long, 50);
    expect(result.length).toBeLessThanOrEqual(50);
    expect(result.endsWith('…')).toBe(true);
    expect(result).not.toMatch(/[,.;:!?\- ]…$/);

    const punctuated = `${'word '.repeat(20)}.`;
    const trimmed = truncateText(punctuated, 20);
    expect(trimmed).toBe('word word word word…');
  });
});

describe('recipeJsonLd', () => {
  const base: RecipeSeoInput = {
    title: 'Masala Omelette',
    description: 'A quick breakfast omelette.',
    slug: 'masala-omelette',
    coverImageUrl: 'https://images.example.com/omelette.jpg',
    authorName: 'Demo Chef',
    authorUsername: 'demo_chef',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    prepTimeMin: 5,
    cookTimeMin: 10,
    servings: 2,
    categoryName: 'Breakfast',
    cuisineName: 'Indian',
    isVeg: true,
    ingredients: ['2 eggs', ' 1 onion ', ''],
    instructions: ['Beat the eggs.', 'Cook until golden.'],
    ratingAvg: 4.5,
    ratingCount: 12,
  };

  it('builds schema.org Recipe data for a rated vegetarian recipe', () => {
    const data = recipeJsonLd({ ...base, slug: 'masala omelette' });

    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('Recipe');
    expect(data.name).toBe('Masala Omelette');
    expect(data.url).toMatch(/\/recipes\/masala%20omelette$/);
    expect(data.mainEntityOfPage).toBe(data.url);
    expect(data.author).toMatchObject({
      '@type': 'Person',
      name: 'Demo Chef',
      url: expect.stringMatching(/\/profile\/demo_chef$/),
    });
    expect(data.image).toEqual(['https://images.example.com/omelette.jpg']);
    expect(data.prepTime).toBe('PT5M');
    expect(data.cookTime).toBe('PT10M');
    expect(data.totalTime).toBe('PT15M');
    expect(data.recipeYield).toBe('2 servings');
    expect(data.recipeIngredient).toEqual(['2 eggs', '1 onion']);
    expect(data.recipeInstructions).toEqual([
      { '@type': 'HowToStep', position: 1, text: 'Beat the eggs.' },
      { '@type': 'HowToStep', position: 2, text: 'Cook until golden.' },
    ]);
    expect(data.suitableForDiet).toBe('https://schema.org/VegetarianDiet');
    expect(data.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: 4.5,
      ratingCount: 12,
      bestRating: 5,
      worstRating: 1,
    });
    expect(data.datePublished).toBe(base.createdAt);
    expect(data.dateModified).toBe(base.updatedAt);
  });

  it('omits rating, image and vegetarian diet when not applicable', () => {
    const data = recipeJsonLd({
      ...base,
      coverImageUrl: null,
      isVeg: false,
      ratingAvg: 0,
      ratingCount: 0,
      updatedAt: undefined,
    });

    expect(data).not.toHaveProperty('aggregateRating');
    expect(data).not.toHaveProperty('image');
    expect(data).not.toHaveProperty('suitableForDiet');
    expect(data.dateModified).toBe(base.createdAt);
  });

  it('uses local upload URLs for recipe images', () => {
    const data = recipeJsonLd({ ...base, coverImageUrl: '/uploads/omelette.jpg' });
    expect(data.image).toEqual([`${API_ORIGIN}/uploads/omelette.jpg`]);
  });
});

describe('static route metadata', () => {
  it('returns indexable metadata for public pages', () => {
    expect(getStaticRouteSeo('/')).toMatchObject({
      title: 'RecipeHub — Easy Recipes, Meal Planning & Cloud Kitchens',
    });
    expect(getStaticRouteSeo('/recipes/')).toMatchObject({
      title: 'Easy Recipes for Every Meal | RecipeHub',
    });
    expect(getStaticRouteSeo('/recipes?page=2')).toEqual(getStaticRouteSeo('/recipes'));
    expect(getStaticRouteSeo('/kitchens')?.noIndex).toBeUndefined();
    expect(getStaticRouteSeo('/search')?.noIndex).toBeUndefined();
    expect(getStaticRouteSeo('/community')?.noIndex).toBeUndefined();
    expect(getStaticRouteSeo('/privacy')?.noIndex).toBeUndefined();
  });

  it('marks private, auth and edit routes as noindex', () => {
    for (const path of [
      '/login',
      '/register',
      '/forgot-password',
      '/reset-password',
      '/verify-email',
      '/confirm-email-change',
      '/orders',
      '/orders/order-123',
      '/kitchen',
      '/addresses',
      '/admin',
      '/create',
      '/my-recipes',
      '/planner',
      '/recipes/masala-omelette/edit',
    ]) {
      expect(getStaticRouteSeo(path)?.noIndex, path).toBe(true);
    }
    expect(getStaticRouteSeo('/orders/order-123')?.title).toBe('Order Details | RecipeHub');
    expect(getStaticRouteSeo('/recipes/masala-omelette/edit')?.title).toBe(
      'Edit Recipe | RecipeHub',
    );
  });

  it('does not block public kitchen listing metadata when matching private kitchen dashboard', () => {
    expect(getStaticRouteSeo('/kitchen')?.noIndex).toBe(true);
    expect(getStaticRouteSeo('/kitchens')?.noIndex).toBeUndefined();
  });

  it('leaves dynamic public routes to the page and treats unknown paths as not found', () => {
    expect(getStaticRouteSeo('/recipes/masala-omelette')).toBeNull();
    expect(getStaticRouteSeo('/kitchens/demo-kitchen')).toBeNull();
    expect(getStaticRouteSeo('/profile/demo_chef')).toBeNull();

    expect(isDynamicPublicSeoPath('/recipes/masala-omelette')).toBe(true);
    expect(isDynamicPublicSeoPath('/kitchens/demo-kitchen')).toBe(true);
    expect(isDynamicPublicSeoPath('/profile/demo_chef')).toBe(true);
    expect(isDynamicPublicSeoPath('/recipes/masala-omelette/edit')).toBe(false);
    expect(isDynamicPublicSeoPath('/kitchens')).toBe(false);

    expect(getStaticRouteSeo('/does-not-exist')).toEqual(NOT_FOUND_SEO);
    expect(getStaticRouteSeo('/recipes/a/b/c')).toEqual(NOT_FOUND_SEO);
    expect(getStaticRouteSeo('/profile/demo_chef/extra')).toEqual(NOT_FOUND_SEO);
  });
});
