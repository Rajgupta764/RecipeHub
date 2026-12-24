import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // One shared database — run suites one file at a time so fixtures never overlap.
    fileParallelism: false,
    // Strict single-use refresh tokens so the reuse-detection tests assert
    // revocation; the dev server keeps a 30s lost-response grace instead.
    // AI calls never hit the network in tests: the assistant runs its
    // deterministic fallback (FEATURES C6).
    env: { REFRESH_REUSE_GRACE_MS: '0', AI_ENABLED: 'false' },
  },
});
