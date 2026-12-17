import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/**', '.dist-*/**', '.runtime-test-*/**', 'assets/**', 'test-results/**', 'playwright-report/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.{js,mjs}'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['scripts/**/*.{js,mjs}', 'tests/**/*.{js,mjs}'],
    // Browser smoke tests also use functions evaluated inside the page.
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
];
