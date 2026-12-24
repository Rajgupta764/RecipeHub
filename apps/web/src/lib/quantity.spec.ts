import { describe, expect, it } from 'vitest';
import {
  formatFraction,
  formatIngredientLine,
  formatQuantity,
  pluralizeIngredient,
} from './quantity';

describe('formatQuantity — US measures (cups, tbsp, tsp)', () => {
  it('uses unicode fractions for ¼ cup scaled to 3 and 6 servings', () => {
    expect(formatQuantity(0.25 * 3, 'cup')).toBe('¾ cup');
    expect(formatQuantity(0.25 * 6, 'cup')).toBe('1½ cups');
  });

  it('keeps scaled quantities tidy (no 0.1875 or 0.375)', () => {
    expect(formatQuantity((0.25 * 3) / 4, 'cup')).toBe('⅛ cup');
    expect(formatQuantity((0.25 * 6) / 4, 'cup')).toBe('⅓ cup');
  });

  it('rounds to the nearest practical fraction (1/8, 1/4, 1/3, 1/2, 2/3, 3/4)', () => {
    expect(formatFraction(0.2)).toMatchObject({ text: '¼', numeric: 0.25 });
    expect(formatFraction(0.3)).toEqual({ text: '⅓', numeric: 1 / 3 });
    expect(formatFraction(0.4)).toEqual({ text: '⅓', numeric: 1 / 3 });
    expect(formatFraction(0.6)).toEqual({ text: '⅔', numeric: 2 / 3 });
    expect(formatFraction(1.9).text).toBe('2');
  });

  it('never shows raw decimals like 0.3 tsp or 0.33 cup', () => {
    expect(formatQuantity(0.3, 'tsp')).toBe('⅓ tsp');
    expect(formatQuantity(0.33, 'cup')).toBe('⅓ cup');
    expect(formatQuantity(0.66, 'cup')).toBe('⅔ cup');
    expect(formatQuantity(1.25, 'tbsp')).toBe('1¼ tbsp');
    expect(formatQuantity(0.3, 'tsp')).not.toContain('0.3');
  });

  it('turns spoonfuls below 1/8 tsp into a pinch', () => {
    expect(formatQuantity(0.1, 'tsp')).toBe('a pinch');
    expect(formatQuantity(0.05, 'pinch')).toBe('a pinch');
    expect(formatQuantity(2, 'pinch')).toBe('2 pinches');
  });

  it('keeps tbsp/tsp short and pluralises cups only above 1', () => {
    expect(formatQuantity(0.5, 'cup')).toBe('½ cup');
    expect(formatQuantity(1, 'cup')).toBe('1 cup');
    expect(formatQuantity(2, 'tbsp')).toBe('2 tbsp');
  });
});

describe('formatQuantity — grams, ml, kg, l', () => {
  it('rounds grams to 5 (<50), 10 (50–500) and 25 (>500) steps', () => {
    expect(formatQuantity(46, 'g')).toBe('45 g');
    expect(formatQuantity(3, 'g')).toBe('5 g');
    expect(formatQuantity(123, 'g')).toBe('120 g');
    expect(formatQuantity(640, 'g')).toBe('650 g');
    expect(formatQuantity(49, 'g')).toBe('50 g');
  });

  it('converts 1000 g / 1000 ml to kg / l with at most one decimal', () => {
    expect(formatQuantity(1000, 'g')).toBe('1 kg');
    expect(formatQuantity(1500, 'g')).toBe('1.5 kg');
    expect(formatQuantity(1250, 'g')).toBe('1.3 kg');
    expect(formatQuantity(1000, 'ml')).toBe('1 l');
    expect(formatQuantity(1500, 'ml')).toBe('1.5 l');
    expect(formatQuantity(250, 'ml')).toBe('250 ml');
    expect(formatQuantity(1, 'l')).toBe('1 l');
    expect(formatQuantity(0.5, 'l')).toBe('500 ml');
  });

  it('applies the same rounding to ml', () => {
    expect(formatQuantity(248, 'ml')).toBe('250 ml');
    expect(formatQuantity(18, 'ml')).toBe('20 ml');
    expect(formatQuantity(640, 'ml')).toBe('650 ml');
  });
});

describe('formatQuantity — pieces and countable items', () => {
  it('rounds pieces to whole numbers and never shows decimals', () => {
    expect(formatQuantity(2.4, 'piece', { name: 'Potato' })).toBe('2');
    expect(formatQuantity(2.6, 'piece', { name: 'Carrot' })).toBe('3');
    expect(formatQuantity(0.4, 'piece', { name: 'Green Chilli' })).toBe('1');
    expect(formatQuantity(1.5, 'piece', { name: 'Lemon' })).toBe('2');
  });

  it('allows a half only for onion, cabbage and cauliflower', () => {
    expect(formatQuantity(0.4, 'piece', { name: 'Onion' })).toBe('½');
    expect(formatQuantity(1.5, 'piece', { name: 'Cabbage' })).toBe('1½');
    expect(formatQuantity(2.5, 'piece', { name: 'Cauliflower' })).toBe('2½');
  });

  it('drops "piece" and displays names naturally', () => {
    expect(formatIngredientLine({ name: 'Curry Leaves', quantity: 8, unit: 'piece' })).toEqual({
      amount: '8',
      name: 'Curry Leaves',
    });
    expect(formatIngredientLine({ name: 'Onion', quantity: 1, unit: 'piece' })).toEqual({
      amount: '1',
      name: 'Onion',
    });
    expect(formatIngredientLine({ name: 'Potato', quantity: 3, unit: 'piece' })).toEqual({
      amount: '3',
      name: 'Potatoes',
    });
    expect(formatIngredientLine({ name: 'Onion', quantity: 0.5, unit: 'piece' })).toEqual({
      amount: '½',
      name: 'Onion',
    });
  });
});

describe('formatQuantity — staples, to taste and pinches', () => {
  it('reads tiny staple amounts as "to taste"', () => {
    expect(formatQuantity(0.125, 'tsp', { name: 'Salt', isStaple: true })).toBe('to taste');
    expect(formatQuantity(0.1, 'tsp', { name: 'Black Pepper' })).toBe('to taste');
    expect(formatQuantity(2, 'g', { name: 'Salt', isStaple: true })).toBe('to taste');
    expect(formatQuantity(1, 'to-taste', { name: 'Salt' })).toBe('to taste');
  });

  it('keeps meaningful staple amounts numeric', () => {
    expect(formatQuantity(1, 'tsp', { name: 'Salt', isStaple: true })).toBe('1 tsp');
    expect(formatQuantity(1, 'tbsp', { name: 'Oil', isStaple: true })).toBe('1 tbsp');
    expect(formatQuantity(0.5, 'tsp', { name: 'Turmeric' })).toBe('½ tsp');
  });

  it('does not turn non-staple spoonfuls into "to taste"', () => {
    expect(formatQuantity(0.1, 'tsp', { name: 'Asafoetida' })).toBe('a pinch');
    expect(formatQuantity(0.125, 'tsp', { name: 'Saffron' })).toBe('⅛ tsp');
  });
});

describe('pluralizeIngredient', () => {
  it('handles Indian ingredient names', () => {
    expect(pluralizeIngredient('Onion', 1)).toBe('Onion');
    expect(pluralizeIngredient('Onion', 2)).toBe('Onions');
    expect(pluralizeIngredient('Potato', 3)).toBe('Potatoes');
    expect(pluralizeIngredient('Tomato', 4)).toBe('Tomatoes');
    expect(pluralizeIngredient('Green Chilli', 6)).toBe('Green Chillies');
    expect(pluralizeIngredient('Bay Leaf', 2)).toBe('Bay Leaves');
    expect(pluralizeIngredient('Curry Leaves', 8)).toBe('Curry Leaves');
    expect(pluralizeIngredient('Egg', 3)).toBe('Eggs');
  });
});
