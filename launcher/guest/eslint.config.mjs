import js from '@eslint/js'
export default [
  { ignores: ['out/**', 'node_modules/**'] },
  { ...js.configs.recommended, languageOptions:{ globals:{
    process:'readonly', console:'readonly', Buffer:'readonly', setTimeout:'readonly',
    clearTimeout:'readonly', URLSearchParams:'readonly', URL:'readonly', fetch:'readonly'
  } } }
]
