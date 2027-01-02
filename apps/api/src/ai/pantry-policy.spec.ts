import { describe, expect, it } from 'vitest';
import { isBasicSpice, PANTRY_VARIANTS } from './pantry-policy.js';

describe('AI pantry policy', () => {
  it('assumes common shelf-stable spices, with or without category', () => {
    expect(isBasicSpice('Turmeric', 'Spice')).toBe(true);
    expect(isBasicSpice('  Cumin ')).toBe(true);
    expect(isBasicSpice('Garam Masala')).toBe(true);
    expect(isBasicSpice('Black Pepper', 'spice')).toBe(true);
    expect(isBasicSpice('Kasuri Methi')).toBe(true);
  });

  it('never assumes fresh aromatics, herbs, saffron or non-spices', () => {
    expect(isBasicSpice('Green Chilli', 'Spice')).toBe(false);
    expect(isBasicSpice('Green Chili', 'Spice')).toBe(false);
    expect(isBasicSpice('Curry Leaves', 'Spice')).toBe(false);
    expect(isBasicSpice('Mint', 'Spice')).toBe(false);
    expect(isBasicSpice('Saffron', 'Spice')).toBe(false);
    expect(isBasicSpice('Basil', 'Spice')).toBe(false);
    expect(isBasicSpice('Onion', 'Vegetable')).toBe(false);
    expect(isBasicSpice('Yogurt', 'Dairy')).toBe(false);
    expect(isBasicSpice('Chicken', 'Meat')).toBe(false);
    expect(isBasicSpice('')).toBe(false);
  });

  it('maps rice and basmati rice as interchangeable variants', () => {
    expect(PANTRY_VARIANTS['rice']).toEqual(['Basmati Rice']);
    expect(PANTRY_VARIANTS['basmati rice']).toEqual(['Rice']);
  });
});
