import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

let outDir = 'dist'

export default defineConfig(({ mode }) => {
  // Mock mode is decided when the app is built, so a build for the real backend contains no demo data or mock server at all.
  const useMock = mode === 'test' || loadEnv(mode, process.cwd(), '').VITE_USE_MOCK !== 'false'
  return {
  define: { __USE_MOCK__: JSON.stringify(useMock) },
  plugins: [
    react(),
    tailwindcss(),
    {
      // The demo service worker has no place in a build that talks to the real backend.
      name: 'drop-mock-worker',
      apply: 'build',
      configResolved(config) {
        outDir = resolve(config.root, config.build.outDir)
      },
      closeBundle() {
        if (loadEnv(mode, process.cwd(), '').VITE_USE_MOCK === 'false') rmSync(resolve(outDir, 'mockServiceWorker.js'), { force: true })
      },
    },
  ],
  test: { environment: 'jsdom', globals: true, setupFiles: './src/test-setup.ts' },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
}
})
