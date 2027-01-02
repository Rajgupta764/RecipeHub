import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_ORIGIN,
  getAccessToken,
  refreshSession,
  resolveMediaUrls,
  setAccessToken,
} from './api';

describe('refreshSession outcomes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setAccessToken(null);
  });

  it('keeps the access token on a transient server failure', async () => {
    setAccessToken('still-valid');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));

    await expect(refreshSession()).resolves.toBe('transient');
    expect(getAccessToken()).toBe('still-valid');
  });

  it('keeps the access token on a network failure', async () => {
    setAccessToken('still-valid');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(refreshSession()).resolves.toBe('transient');
    expect(getAccessToken()).toBe('still-valid');
  });

  it('clears the access token on a definitive 401', async () => {
    setAccessToken('expired');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    await expect(refreshSession()).resolves.toBe('unauthorized');
    expect(getAccessToken()).toBeNull();
  });

  it('stores the rotated access token on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ accessToken: 'fresh' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    await expect(refreshSession()).resolves.toBe('ok');
    expect(getAccessToken()).toBe('fresh');
  });
});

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
