import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: { manualChunks: { flow: ['@xyflow/react'] } },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      scope: './',
      manifest: {
        id: './',
        name: 'StackAtlas',
        short_name: 'StackAtlas',
        description: 'Local-first infrastructure & dependency topology canvas for developers',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#0b1119',
        background_color: '#0b1119',
        icons: [{ src: './mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
      },
      workbox: {
        cacheId: 'stackatlas',
        // Hash routes share the precached directory index at each deployment path.
        navigateFallback: null,
        globPatterns: ['**/*.{html,js,css,svg,woff,woff2,webmanifest}'],
      },
    }),
  ],
})
