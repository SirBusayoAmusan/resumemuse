import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: ['dist/', 'coverage/', 'node_modules/'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
  {
    files: ['tests/**/*.{ts,js}', '*.config.ts', 'vite.config.ts', 'scripts/**/*.{js,mjs}', 'api/**/*.js'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
);
