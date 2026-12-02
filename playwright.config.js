import { defineConfig, devices } from '@playwright/test'

// Pruebas e2e: recorren la app como un usuario. Usan el LLM simulado para que el resultado no dependa
// de la red; las salas usan el relé real. Ver e2e/.
// Puertos configurables para correr varias copias en paralelo (E2E_PUERTO_SALAS, E2E_PUERTO_APP, E2E_PUERTO_PWA, E2E_PUERTO_IA)
const P_SALAS = process.env.E2E_PUERTO_SALAS || '8790'
const P_APP = process.env.E2E_PUERTO_APP || '5199'
const P_PWA = process.env.E2E_PUERTO_PWA || '5198'
const P_IA = process.env.E2E_PUERTO_IA || '5196'
process.env.E2E_PUERTO_SALAS = P_SALAS
const SALAS = `ws://localhost:${P_SALAS}`
const ENV = `VITE_LLM_PROVIDER=mock VITE_SALAS_URL=${SALAS}`

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${P_APP}`, ...devices['Pixel 7'], browserName: 'chromium' },
  projects: [
    { name: 'app', testIgnore: /pwa\.spec|ia-remota\.spec/ },
    { name: 'pwa', testMatch: /pwa\.spec/, use: { baseURL: `http://localhost:${P_PWA}` } },
    // IA en internet por el proxy /api/reflexion (la prueba intercepta la petición; nunca llama a un modelo real)
    { name: 'ia-remota', testMatch: /ia-remota\.spec/, use: { baseURL: `http://localhost:${P_IA}` } },
  ],
  webServer: [
    { command: `PUERTO=${P_SALAS} node server/salas.mjs`, port: Number(P_SALAS), reuseExistingServer: false },
    { command: `${ENV} npx vite --port ${P_APP} --strictPort`, port: Number(P_APP), reuseExistingServer: false },
    { command: `VITE_LLM_PROVIDER=remoto VITE_SALAS_URL=${SALAS} npx vite --port ${P_IA} --strictPort`, port: Number(P_IA), reuseExistingServer: false },
    { command: `${ENV} npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${P_PWA} --strictPort`, port: Number(P_PWA), reuseExistingServer: false, timeout: 60_000 },
  ],
})
