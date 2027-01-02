import { describe, expect, it } from 'vitest';
import { isBasicSpice } from '../ai/pantry-policy.js';
import { computeMatch, type RecipeIngredientLite } from './match.js';

function ing(ingredientId: string, name: string, isStaple = false): RecipeIngredientLite {
  return { ingredientId, name, isStaple };
}

describe('computeMatch (FEATURES C1)', () => {
  const potato = ing('ing_potato', 'Potato');
  const onion = ing('ing_onion', 'Onion');
  const tomato = ing('ing_tomato', 'Tomato');
  const rice = ing('ing_rice', 'Rice');
  const salt = ing('ing_salt', 'Salt', true);

  it('4/4 ingredients → 100% with empty missing/matched lists', () => {
    const result = computeMatch(
      [potato, onion, tomato, rice],
      new Set(['ing_potato', 'ing_onion', 'ing_tomato', 'ing_rice']),
    );
    expect(result).toEqual({
      matched: 4,
      total: 4,
      percent: 100,
      missing: [],
      matchedNames: ['Potato', 'Onion', 'Tomato', 'Rice'],
    });
  });

  it('3/4 → 75% with the right name missing, in recipe order', () => {
    const result = computeMatch(
      [potato, onion, tomato, rice],
      new Set(['ing_potato', 'ing_onion', 'ing_tomato']),
    );
    expect(result?.percent).toBe(75);
    expect(result?.matched).toBe(3);
    expect(result?.total).toBe(4);
    expect(result?.missing).toEqual(['Rice']);
    expect(result?.matchedNames).toEqual(['Potato', 'Onion', 'Tomato']);
  });

  it('staples never count toward the denominator', () => {
    // 2 required + 1 staple; user has both required → staples-only noise ignored.
    const result = computeMatch([potato, onion, salt], new Set(['ing_potato', 'ing_onion']));
    expect(result).toMatchObject({ matched: 2, total: 2, percent: 100, missing: [] });
  });

  it('a recipe needing only staples cannot be scored → null (excluded)', () => {
    expect(computeMatch([salt], new Set(['ing_salt']))).toBeNull();
    expect(computeMatch([salt], new Set())).toBeNull();
    expect(computeMatch([], new Set())).toBeNull();
  });

  it('zero match → 0% with every required ingredient listed as missing', () => {
    const result = computeMatch([potato, onion, rice], new Set(['ing_tomato']));
    expect(result).toEqual({
      matched: 0,
      total: 3,
      percent: 0,
      missing: ['Potato', 'Onion', 'Rice'],
      matchedNames: [],
    });
  });

  it('rounds half-up percentages', () => {
    // 1 of 3 = 33.33 → 33; 2 of 3 = 66.67 → 67.
    const one = computeMatch([potato, onion, tomato], new Set(['ing_potato']));
    expect(one?.percent).toBe(33);
    const two = computeMatch([potato, onion, tomato], new Set(['ing_potato', 'ing_onion']));
    expect(two?.percent).toBe(67);
  });

  it('optional (non-staple) ingredients still count — spec scores all non-staples', () => {
    const optionalCheese = ing('ing_cheese', 'Cheese');
    const result = computeMatch([potato, optionalCheese], new Set(['ing_potato']));
    expect(result).toMatchObject({ matched: 1, total: 2, percent: 50, missing: ['Cheese'] });
  });

  it('deduplicates nothing on its own — duplicate ids in the user set are fine', () => {
    const result = computeMatch([potato, potato], new Set(['ing_potato']));
    expect(result).toMatchObject({ matched: 2, total: 2, percent: 100 });
  });

  it('excludes assumed ingredients from the denominator and missing list', () => {
    const cumin: RecipeIngredientLite = {
      ingredientId: 'ing_cumin',
      name: 'Cumin',
      isStaple: false,
      category: 'Spice',
    };
    const result = computeMatch(
      [potato, cumin, onion],
      new Set(['ing_potato']),
      { isAssumed: (i) => isBasicSpice(i.name, i.category) },
    );
    expect(result).toEqual({
      matched: 1,
      total: 2,
      percent: 50,
      missing: ['Onion'],
      matchedNames: ['Potato'],
    });
  });

  it('cannot score a recipe made only of staples and assumed spices', () => {
    const cumin: RecipeIngredientLite = {
      ingredientId: 'ing_cumin',
      name: 'Cumin',
      isStaple: false,
      category: 'Spice',
    };
    const result = computeMatch(
      [salt, cumin],
      new Set(['ing_salt', 'ing_cumin']),
      { isAssumed: (i) => isBasicSpice(i.name, i.category) },
    );
    expect(result).toBeNull();
  });
});
