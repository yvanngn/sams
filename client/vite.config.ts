import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // chemins relatifs : le jeu fonctionne à la racine comme sous /sams/
  base: './',
  resolve: { alias: { '@sams/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)) } },
  server: { host: true, port: 5173, proxy: { '/api': 'http://localhost:3000' } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
