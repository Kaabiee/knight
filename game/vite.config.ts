/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';
import { guardar } from '../tools/vite-plugin-guardar.ts';

const raizProyecto = resolve(import.meta.dirname, '..');

export default defineConfig({
  plugins: [svelte(), guardar({ raiz: raizProyecto })],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    target: 'es2023',
    // El Taller (/taller) nunca entra en la demo publicada: solo index.html.
    rollupOptions: { input: { juego: resolve(import.meta.dirname, 'index.html') } },
    chunkSizeWarningLimit: 6000,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
  },
});
