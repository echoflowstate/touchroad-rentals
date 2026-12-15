/// <reference types="vitest" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Preload only the display face (Overpass, latin, variable weight). The file
 * name is hashed at build time, so the link is injected after bundling.
 */
function preloadDisplayFont(): Plugin {
  return {
    name: 'preload-display-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const bundle = ctx.bundle ?? {}
        const file = Object.keys(bundle).find((name) => /overpass-latin-wght-normal.*\.woff2$/.test(name))
        if (!file) return []
        return [
          {
            tag: 'link',
            attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${file}`, crossorigin: '' },
            injectTo: 'head-prepend',
          },
        ]
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), preloadDisplayFont()],
  // The lazy 3D chunk (stage) is about 545 kB raw, 140 kB gzipped; its own budget is 250 kB gzipped.
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 600 },
  test: {
    globals: true,
    environment: 'jsdom',
    environmentMatchGlobs: [
      ['src/server/**', 'node'],
      ['src/shared/**', 'node'],
    ],
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
