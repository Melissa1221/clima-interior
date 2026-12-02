// Captura de la reflexión con la IA real (proveedor «remoto» → proxy /api/reflexion → Groq).
// Uso: GROQ_API_KEY=... node scripts/captura-ia-real.mjs   (deja docs/capturas/v3/57-reflexion-ia-real.png)
import { spawn } from 'node:child_process'
import { chromium } from '@playwright/test'

const PUERTO = Number(process.env.PUERTO ?? 5183)
const BASE = `http://localhost:${PUERTO}/`
const SALIDA = new URL('../docs/capturas/v3/', import.meta.url).pathname
const servidor = spawn('npx', ['vite', '--port', String(PUERTO), '--strictPort'], { stdio: 'ignore', env: { ...process.env, VITE_LLM_PROVIDER: 'remoto' } })
const navegador = await chromium.launch()
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE)).ok) break } catch { /* aún no arranca */ } await new Promise((r) => setTimeout(r, 250)) }
  const ctx = await navegador.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, serviceWorkers: 'block' })
  const p = await ctx.newPage()
  await p.addInitScript(() => localStorage.setItem('clima-interior:perfil', JSON.stringify({
    primerUso: { completo: true, edad: 'adulto' }, preferencias: { tema: 'claro' },
    avisos: { ia: true, accesibilidad: true, instalar: true }, privacidad: { iaEnInternet: true }, registros: [],
  })))
  await p.goto(BASE); await p.waitForTimeout(600)
  await p.getByRole('radio', { name: /Lluvia/ }).first().click()
  await p.getByRole('button', { name: /^Escribir/ }).first().click()
  await p.getByRole('textbox').fill('Hoy estuve palteada por la expo de IHC, dormí poco pero al final salió bien y me sentí aliviada')
  await p.getByRole('button', { name: 'Listo' }).first().click()
  await p.getByText('Toca las nubes').waitFor({ timeout: 15000 })
  await p.screenshot({ path: `${SALIDA}57-emociones-ia-real.png` })
  await p.locator('.nube').first().click(); await p.getByRole('button', { name: 'Seguir' }).first().click()
  await p.waitForTimeout(1500)
  await p.screenshot({ path: `${SALIDA}58-reflexion-ia-real.png` })
  console.log('reflexión:', await p.locator('.reflexion').first().textContent())
} finally {
  await navegador.close(); servidor.kill()
}
