import { describe, expect, it } from 'vitest';
import { API_ORIGIN, resolveMediaUrls } from './api';

describe('resolveMediaUrls', () => {
  it('prefixes local upload paths with the API origin', () => {
    expect(resolveMediaUrls('/uploads/avatars/a.png')).toBe(`${API_ORIGIN}/uploads/avatars/a.png`);
  });

  it('leaves external URLs and non-upload text untouched', () => {
    expect(resolveMediaUrls('https://images.example.com/a.jpg')).toBe(
      'https://images.example.com/a.jpg',
    );
    expect(resolveMediaUrls('hello')).toBe('hello');
  });

  it('walks arrays and nested response objects', () => {
    expect(
      resolveMediaUrls({
        avatarUrl: '/uploads/avatars/a.png',
        dishes: [{ imageUrl: '/uploads/dishes/d.jpg' }, { imageUrl: null }],
      }),
    ).toEqual({
      avatarUrl: `${API_ORIGIN}/uploads/avatars/a.png`,
      dishes: [{ imageUrl: `${API_ORIGIN}/uploads/dishes/d.jpg` }, { imageUrl: null }],
    });
  });
});
