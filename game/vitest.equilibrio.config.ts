import { defineConfig } from 'vitest/config';

// Simulador de equilibrio (F6): `npm run equilibrio`. Un proceso por fragmento.
export default defineConfig({
  test: { include: ['tests/equilibrio/*.test.ts'], environment: 'node', pool: 'forks', fileParallelism: true, maxWorkers: 8, testTimeout: 900_000 },
});
