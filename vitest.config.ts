import { defineConfig } from 'vitest/config'
import path from 'path'

// Config apenas do vitest (nao interfere no build do vite).
export default defineConfig({
  resolve: {
    alias: [
      {
        find: '@',
        replacement: path.resolve(__dirname, './src'),
      },
    ],
  },
  test: {
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
  },
})
