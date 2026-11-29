import { defineConfig } from 'vitest/config';

// VITE_TARGET selects the build flavour: 'web' | 'crazygames' | 'none'.
// It is read here so it is available both at build time (define) and in code
// via import.meta.env.VITE_TARGET.
const target = process.env.VITE_TARGET ?? 'none';

export default defineConfig({
  // Relative base so the static build works on its own site, a portal zip,
  // or a subpath without extra configuration.
  base: './',
  define: {
    __BUILD_TARGET__: JSON.stringify(target),
  },
  build: {
    target: 'es2022',
    // Ship no source map in the portal bundle (smaller zip, no source exposed).
    sourcemap: target !== 'crazygames',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,js}', 'src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
    },
  },
});
