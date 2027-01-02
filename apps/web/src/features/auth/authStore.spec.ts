import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  refreshSession: vi.fn(),
  setAccessToken: vi.fn(),
}));

vi.mock('../../lib/api', () => ({
  api: { get: mocks.get, post: mocks.post },
  refreshSession: mocks.refreshSession,
  setAccessToken: mocks.setAccessToken,
}));

import { type AuthUser, useAuth } from './authStore';

const user: AuthUser = {
  id: 'user-1',
  name: 'Demo Chef',
  username: 'demo_chef',
  email: 'demo@example.com',
  bio: null,
  avatarUrl: null,
  interests: [],
  role: 'USER',
  emailVerifiedAt: null,
  createdAt: '2027-01-01T00:00:00.000Z',
};

describe('authStore bootstrap', () => {
  beforeEach(() => {
    useAuth.setState({ user: null, status: 'loading' });
    mocks.get.mockReset();
    mocks.post.mockReset();
    mocks.refreshSession.mockReset();
    mocks.setAccessToken.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('restores the session after a transient boot failure', async () => {
    vi.useFakeTimers();
    mocks.refreshSession.mockResolvedValueOnce('transient').mockResolvedValueOnce('ok');
    mocks.get.mockResolvedValueOnce({ data: user });

    const boot = useAuth.getState().bootstrap();
    await vi.advanceTimersByTimeAsync(500);
    await boot;

    expect(useAuth.getState().status).toBe('authenticated');
    expect(useAuth.getState().user).toEqual(user);
  });

  it('keeps waiting through repeated transient failures instead of logging out', async () => {
    vi.useFakeTimers();
    let calls = 0;
    mocks.refreshSession.mockImplementation(async () => {
      calls += 1;
      return calls <= 8 ? 'transient' : 'unauthorized';
    });

    const boot = useAuth.getState().bootstrap();
    await vi.advanceTimersByTimeAsync(31_500);

    expect(calls).toBe(8);
    expect(useAuth.getState().status).toBe('loading');

    await vi.advanceTimersByTimeAsync(8_000);
    await boot;

    expect(useAuth.getState().status).toBe('anonymous');
  });

  it('deduplicates concurrent bootstrap calls', async () => {
    let finish: ((outcome: 'ok' | 'unauthorized' | 'transient') => void) | undefined;
    mocks.refreshSession.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );

    const first = useAuth.getState().bootstrap();
    const second = useAuth.getState().bootstrap();

    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    finish?.('unauthorized');
    await Promise.all([first, second]);
    expect(useAuth.getState().status).toBe('anonymous');
  });
});
