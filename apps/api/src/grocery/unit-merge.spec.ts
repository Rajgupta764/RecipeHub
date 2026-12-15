import { describe, expect, it } from 'vitest';
import { aggregateIngredients, scaleQuantity, unitFamily, type ScaledIngredient } from './unit-merge.js';

function line(ingredientId: string, name: string, quantity: number, unit: string): ScaledIngredient {
  return { ingredientId, name, quantity, unit };
}

describe('scaleQuantity (F1)', () => {
  it('scales by entry servings / recipe servings', () => {
    expect(scaleQuantity(500, 2, 4)).toBe(250);
    expect(scaleQuantity(4, 8, 4)).toBe(8);
    expect(scaleQuantity(1.5, 3, 6)).toBe(0.75);
  });

  it('rejects non-positive servings', () => {
    expect(() => scaleQuantity(100, 0, 4)).toThrow();
    expect(() => scaleQuantity(100, 2, 0)).toThrow();
  });
});

describe('unitFamily', () => {
  it('classifies SCHEMA §4.19 families', () => {
    expect(unitFamily('g')).toBe('mass');
    expect(unitFamily('kg')).toBe('mass');
    expect(unitFamily('ml')).toBe('volume');
    expect(unitFamily('l')).toBe('volume');
    expect(unitFamily('tsp')).toBe('us');
    expect(unitFamily('tbsp')).toBe('us');
    expect(unitFamily('cup')).toBe('us');
    expect(unitFamily('piece')).toBe('count');
    expect(unitFamily('to-taste')).toBe('free');
    expect(unitFamily('splash')).toBe('raw');
  });
});

describe('aggregateIngredients (F2)', () => {
  it('500 g + 500 g → 1 kg (friendly display)', () => {
    const out = aggregateIngredients([
      line('i1', 'Flour', 500, 'g'),
      line('i1', 'Flour', 500, 'g'),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].quantity).toBe(1);
    expect(out[0].unit).toBe('kg');
  });

  it('merges across units in the same family (kg + g)', () => {
    const out = aggregateIngredients([
      line('i1', 'Rice', 1, 'kg'),
      line('i1', 'Rice', 250, 'g'),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ quantity: 1.25, unit: 'kg' });
  });

  it('keeps incompatible units for one ingredient as separate lines', () => {
    const out = aggregateIngredients([
      line('i1', 'Milk', 2, 'cup'),
      line('i1', 'Milk', 300, 'ml'),
    ]);
    expect(out).toHaveLength(2);
    const cup = out.find((l) => l.unit === 'cup');
    const ml = out.find((l) => l.unit === 'ml');
    expect(cup?.quantity).toBe(2);
    expect(ml?.quantity).toBe(300);
  });

  it('converts tbsp → tsp and back to a friendly tbsp display', () => {
    const out = aggregateIngredients([
      line('i1', 'Ghee', 1, 'tbsp'),
      line('i1', 'Ghee', 1, 'tbsp'),
      line('i1', 'Ghee', 1, 'tbsp'),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ quantity: 3, unit: 'tbsp' }); // 9 tsp → ≥3 → 3 tbsp
  });

  it('sums cups into the cup display at ≥48 tsp', () => {
    const out = aggregateIngredients([
      line('i1', 'Flour', 1, 'cup'),
      line('i1', 'Flour', 1, 'cup'),
    ]);
    expect(out[0]).toMatchObject({ quantity: 2, unit: 'cup' }); // 96 tsp → 2 cup
  });

  it('count units merge only with the exact same unit', () => {
    const out = aggregateIngredients([
      line('i1', 'Potato', 2, 'piece'),
      line('i1', 'Potato', 3, 'piece'),
      line('i1', 'Potato', 1, 'slice'),
    ]);
    expect(out).toHaveLength(2);
    expect(out.find((l) => l.unit === 'piece')?.quantity).toBe(5);
    expect(out.find((l) => l.unit === 'slice')?.quantity).toBe(1);
  });

  it('different ingredients never merge', () => {
    const out = aggregateIngredients([
      line('i1', 'Flour', 100, 'g'),
      line('i2', 'Sugar', 100, 'g'),
    ]);
    expect(out).toHaveLength(2);
  });

  it('serving-scaled sums across recipes (DoD hand-check)', () => {
    // R1: flour 500 g @4 servings, planned 2 → 250 g; R2: flour 200 g @2 servings, planned 2 → 200 g.
    const flour = scaleQuantity(500, 2, 4);
    const flour2 = scaleQuantity(200, 2, 2);
    const out = aggregateIngredients([
      line('i1', 'All Purpose Flour', flour, 'g'),
      line('i1', 'All Purpose Flour', flour2, 'g'),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ quantity: 450, unit: 'g' });
  });
});
