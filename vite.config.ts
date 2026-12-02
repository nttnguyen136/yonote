import { createHash } from 'node:crypto';
import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    cloudflare(),
    {
      name: 'yonote-offline-assets',
      apply: 'build',
      generateBundle(_, bundle) {
        if (this.environment.name !== 'client') return;
        const urls = Object.keys(bundle).filter((name) => name.startsWith('assets/')).sort().map((name) => '/' + name);
        const revision = createHash('sha256').update(JSON.stringify(urls)).digest('hex').slice(0, 16);
        this.emitFile({
          type: 'asset',
          fileName: 'offline-assets.js',
          source: `self.yonoteOfflineAssets = ${JSON.stringify({ revision, urls })};`,
        });
      },
    },
  ],
});
