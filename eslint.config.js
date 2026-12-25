import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'release/', 'node_modules/'] },
  js.configs.recommended,
  { languageOptions: { ecmaVersion: 2025, sourceType: 'module' }, rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }], 'no-empty': ['error', { allowEmptyCatch: true }], 'no-var': 'error', 'prefer-const': ['error', { destructuring: 'all' }], eqeqeq: ['error', 'always', { null: 'ignore' }] } },
  { files: ['src/renderer/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['src/main/**/*.js'], languageOptions: { globals: { ...globals.node, __VERSION__: 'readonly', __dirname: 'readonly' } } },
  { files: ['scripts/**', 'test/**', '*.js'], languageOptions: { globals: { ...globals.node, ...globals.browser, ONLY: 'readonly' } } },
];
