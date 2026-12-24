import { describe, expect, it } from 'vitest';
import { fallbackParse } from './fallback-parse.js';

describe('fallbackParse (FEATURES C6 deterministic path)', () => {
  it('splits on commas, "and" and slashes', () => {
    expect(fallbackParse('potato, onion and rice / dal')).toEqual([
      'potato',
      'onion',
      'rice',
      'dal',
    ]);
  });

  it('strips quantities, units and filler words', () => {
    expect(fallbackParse('2 potatoes, 1 onion, some rice, a few tomatoes')).toEqual([
      'potatoes',
      'onion',
      'rice',
      'tomatoes',
    ]);
    expect(fallbackParse('1 cup flour, 2 tbsp oil')).toEqual(['flour', 'oil']);
    expect(fallbackParse('½ cup milk')).toEqual(['milk']);
  });

  it('drops parentheticals, lowercases and trims', () => {
    expect(fallbackParse('Onion (chopped),  TOMATO  ')).toEqual(['onion', 'tomato']);
  });

  it('answers [] for empty or unusable input', () => {
    expect(fallbackParse('')).toEqual([]);
    expect(fallbackParse('   ')).toEqual([]);
    expect(fallbackParse(', , ,')).toEqual([]);
  });

  it('caps the list at 15 items', () => {
    const text = Array.from({ length: 20 }, (_, i) => `item${i}`).join(', ');
    expect(fallbackParse(text)).toHaveLength(15);
  });

  it('keeps a lone ingredient name untouched', () => {
    expect(fallbackParse('paneer')).toEqual(['paneer']);
  });
});
