import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@sams/shared': fileURLToPath(new URL('./shared/src/index.ts', import.meta.url)) } },
  test: { include: ['tests/unit/**/*.test.ts', 'tests/api/**/*.test.ts'], testTimeout: 30000, fileParallelism: false },
});
