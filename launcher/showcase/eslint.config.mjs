import js from '../../crosswind/node_modules/@eslint/js/src/index.js';
import globals from '../../crosswind/node_modules/globals/index.js';

export default [{
  ...js.configs.recommended,
  languageOptions: { globals: { ...globals.node, ...globals.browser } },
}];
