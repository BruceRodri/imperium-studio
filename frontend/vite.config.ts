import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['mercier-logo.png', 'mercier-icon-192.png', 'mercier-icon-512.png'],
      manifest: {
        name: 'Mercier Barberi',
        short_name: 'Mercier',
        description: 'Agenda, servicios y promociones de Mercier Barberi.',
        lang: 'es',
        theme_color: '#17191b',
        background_color: '#f5f4f1',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/mercier-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/mercier-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
})
