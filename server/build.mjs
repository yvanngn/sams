import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/server.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  // les dépendances npm restent dans node_modules ; le code partagé est intégré au bundle
  external: ['fastify', '@fastify/*', 'drizzle-orm', 'drizzle-orm/*', 'pg', 'pg-native'],
  alias: { '@sams/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)) },
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
});
console.log('Serveur compilé → server/dist/server.js');
