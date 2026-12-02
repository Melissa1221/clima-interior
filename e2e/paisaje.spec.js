// El paisaje vivo: reacciona a la voz (RF-31), se aliviana si el teléfono no da (RNF-17), evoluciona con el uso
// (RF-22) y se lleva como fondo de pantalla solo si la persona lo pide (RF-44).
import { test, expect } from './base.js'
import { microfonoFalso, hablar } from './ayuda.js'

// Micrófono con volumen: un tono cuyo volumen fija la prueba (window.__gananciaMic.gain.value, 0 = silencio)
async function micConVolumen(page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext()
      await ctx.resume()
      const tono = ctx.createOscillator()
      const ganancia = ctx.createGain()
      ganancia.gain.value = 0.8
      const salida = ctx.createMediaStreamDestination()
      tono.connect(ganancia).connect(salida)
      tono.start()
      window.__gananciaMic = ganancia
      return salida.stream
    }
  })
}
const voz = (page) => page.evaluate(() => Number(getComputedStyle(document.documentElement).getPropertyValue('--voz') || 0))
const niebla = (page) => page.locator('.escena--escucha .mundo__niebla').evaluate((el) => Number(getComputedStyle(el).opacity))

test.describe('el paisaje me escucha (RF-31, HU-01 Esc. 2)', () => {

  test('al hablar la niebla se disipa según el volumen y vuelve lentamente al callar', async ({ page }) => {
    await microfonoFalso(page)
    await micConVolumen(page)
    await page.goto('/')
    await page.getByRole('radio', { name: /Nublado/ }).click()
    await hablar(page)
    await expect(page.locator('html')).toHaveAttribute('data-voz', 'activa')
    await expect.poll(() => voz(page)).toBeGreaterThan(0.5)
    expect(await niebla(page)).toBeLessThan(0.6)
    // silencio: baja, pero no de golpe
    await page.evaluate(() => { window.__gananciaMic.gain.value = 0 })
    await page.waitForTimeout(150)
    expect(await voz(page)).toBeGreaterThan(0.1)
    await expect.poll(() => voz(page), { timeout: 5000 }).toBeLessThan(0.05)
    expect(await niebla(page)).toBeGreaterThan(0.9)
    // al terminar de grabar se suelta el micrófono
    await page.getByRole('button', { name: 'Terminar' }).click()
    await expect(page.locator('html')).not.toHaveAttribute('data-voz', 'activa')
  })

  test('con movimiento reducido el paisaje no reacciona', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await microfonoFalso(page)
    await micConVolumen(page)
    await page.goto('/')
    await page.getByRole('radio', { name: /Nublado/ }).click()
    await hablar(page)
    await expect(page.getByText('Te escucho. Sin apuro.')).toBeVisible()
    await page.waitForTimeout(500)
    await expect(page.locator('html')).not.toHaveAttribute('data-voz', 'activa')
    expect(await page.evaluate(() => window.__gananciaMic)).toBeUndefined() // ni siquiera abre el micrófono para esto
  })
})
