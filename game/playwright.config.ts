import { defineConfig } from '@playwright/test';

// Playwright usa el Brave instalado: no descarga navegadores propios (sección 18 del plan).
const BRAVE = process.env.BRAVE_PATH ?? '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';

const navegador = {
  launchOptions: {
    executablePath: BRAVE,
    args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  },
  viewport: { width: 1600, height: 900 },
};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  projects: [
    { name: 'modos', testMatch: /modos\.spec\.ts/, use: { ...navegador, baseURL: 'http://localhost:5199' }, timeout: 200_000 },
    { name: 'humo', testMatch: /humo\.spec\.ts/, use: { ...navegador, baseURL: 'http://localhost:5199' }, timeout: 120_000 },
    { name: 'rendimiento', testMatch: /rendimiento\.spec\.ts/, use: { ...navegador, baseURL: 'http://localhost:5199' }, timeout: 300_000 },
    { name: 'presupuestos', testMatch: /presupuestos\.spec\.ts/, use: { ...navegador, baseURL: 'http://localhost:4199' }, timeout: 180_000 },
  ],
  // Las pruebas de presupuestos miden la versión compilada (vite preview); el resto, el servidor de desarrollo.
  webServer: process.env.LIZA_PREVIEW
    ? { command: 'npx vite preview --port 4199 --strictPort', url: 'http://localhost:4199', reuseExistingServer: true, timeout: 60_000 }
    : { command: 'npx vite --port 5199 --strictPort --bypass-lock', url: 'http://localhost:5199', reuseExistingServer: true, timeout: 60_000 },
});
