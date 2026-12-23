import { defineConfig } from 'vite'
import people from '../kit/people/vite.js'

export default defineConfig({ plugins: [people()] })
