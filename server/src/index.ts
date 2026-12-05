import { buildApp } from './app.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// en production (dist/server.js) : ../drizzle et ../../client/dist ; en dev (src/index.ts) : idem
const root = path.resolve(here, '..');

const { app } = await buildApp({
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://sams:sams@localhost:5432/sams',
  migrationsDir: process.env.MIGRATIONS_DIR ?? path.join(root, 'drizzle'),
  staticDir: process.env.STATIC_DIR ?? path.resolve(root, '../client/dist'),
  logger: process.env.NODE_ENV !== 'test',
  basePath: process.env.BASE_PATH ?? '',
});

const port = Number(process.env.PORT ?? 3000);
await app.listen({ port, host: process.env.HOST ?? '0.0.0.0' });

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    await app.close();
    process.exit(0);
  });
}
