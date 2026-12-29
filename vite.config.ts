import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: false, // src/updates.ts does it
      workbox: { globPatterns: ['**/*.{js,css,html,png,json,woff2,mp3,txt}'], maximumFileSizeToCacheInBytes: 8_000_000 },
      manifest: {
        // The id and the address must never change: the girls' farm is saved under them.
        id: '/gardsspelet/',
        name: 'Liv på ängen', short_name: 'Liv på ängen', lang: 'sv',
        description: 'Ett gårdsspel', start_url: './', scope: './',
        display: 'fullscreen', orientation: 'landscape', background_color: '#6f9e4c', theme_color: '#3b2430',
        icons: [
          { src: 'app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'app-icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'app-icon.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
