import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const UI = ['react', 'react-*', 'react/*', 'zustand', '@/screens/*', '@/components/*', '@/hooks/*', '@/app/*'];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'coverage', 'test-results', 'playwright-report', 'public', '**/__pycache__'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['src/**/*.{ts,tsx}', 'tools/*.ts'], languageOptions: { globals: globals.browser }, plugins: { 'react-hooks': reactHooks }, rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' } },
  // the game knows nothing of its menus, and the rules of a fight or of walking know nothing of graphics either: they also have to run on a server
  { files: ['src/{game,world}/**/*.ts'], rules: { 'no-restricted-imports': ['error', { patterns: UI }] } },
  { files: ['src/game/combat/**/*.ts', 'src/world/core/**/*.ts'], rules: { 'no-restricted-imports': ['error', { patterns: [...UI, 'three', 'three/*', '@/store/*', '@/services/*'] }] } },
  { files: ['tools/**/*.mjs', 'tests/**/*.ts', '*.config.{js,ts}', 'server/**/*.{js,mjs}'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }], '@typescript-eslint/no-unused-expressions': ['error', { allowShortCircuit: true, allowTernary: true }], 'no-empty': ['error', { allowEmptyCatch: true }] } },
);
