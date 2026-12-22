import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// base relatif : le build fonctionne aussi bien en local que sous GitHub Pages (/rouler-trouver/).
// Pages : le jeu (index.html), le banc sonore (son.html) et le visualiseur de zone du Level Designer (viewer.html).
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        son: resolve(__dirname, 'son.html'),
        viewer: resolve(__dirname, 'viewer.html'),
      },
    },
  },
});
