import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/db/migrate.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // Le paquet partagé est consommé en TypeScript source : on l'intègre au bundle.
  noExternal: ['@musicover/shared'],
});
