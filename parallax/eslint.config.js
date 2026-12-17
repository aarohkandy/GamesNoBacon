import eslint from '@eslint/js'
import tseslint from 'typescript-eslint'
export default [
  { ignores: ['node_modules/**','dist/**','public/**'] },
  { ...eslint.configs.recommended, files: ['**/*.js','**/*.mjs'], rules: { ...eslint.configs.recommended.rules, 'no-undef':'off' }},
  ...tseslint.configs.recommended.map(config => ({ ...config, files:['**/*.ts'] })),
  { files:['**/*.ts'], rules: { '@typescript-eslint/no-unused-vars':['error', {argsIgnorePattern:'^_', varsIgnorePattern:'^_'}] } }
]
