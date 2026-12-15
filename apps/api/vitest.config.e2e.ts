import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // One shared database — run suites one file at a time so fixtures never overlap.
    fileParallelism: false,
  },
});
