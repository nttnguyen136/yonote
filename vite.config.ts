import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const PUBLIC_SHELL_ASSETS = [
  '/manifest.webmanifest',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/plantuml/plantuml.js',
  '/plantuml/viz-global.js',
];

export default defineConfig({
  build: {
    // Fonts use same-origin files so they work with the existing font CSP.
    assetsInlineLimit(filePath) {
      if (/\.(?:woff2?|ttf|otf)$/i.test(filePath)) return false;
    },
  },
  plugins: [
    react(),
    cloudflare(),
    {
      name: 'yonote-offline-assets',
      apply: 'build',
      generateBundle(_, bundle) {
        if (this.environment.name !== 'client') return;

        // Vite's hashed client files include lazy chunks, their styles and fonts.
        const buildAssets = Object.keys(bundle)
          .filter((name) => name.startsWith('assets/'))
          .sort()
          .map((name) => `/${name}`);
        const urls = ['/', ...PUBLIC_SHELL_ASSETS, ...buildAssets];
        const fingerprint = createHash('sha256').update(JSON.stringify(urls));
        fingerprint.update(readFileSync(new URL('./index.html', import.meta.url)));
        for (const asset of PUBLIC_SHELL_ASSETS) {
          fingerprint.update(readFileSync(new URL(`./public${asset}`, import.meta.url)));
        }
        const revision = fingerprint.digest('hex').slice(0, 16);

        this.emitFile({
          type: 'asset',
          fileName: 'offline-assets.js',
          source: `self.yonoteOfflineAssets = ${JSON.stringify({ revision, urls })};`,
        });
      },
    },
  ],
});
