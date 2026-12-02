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

test.describe('celular lento (RNF-17, HU-01 Esc. 3)', () => {
  test('si el paisaje cae bajo 30 FPS durante 3 s, la app pasa sola al modo liviano sin interrumpir', async ({ page }) => {
    // Un teléfono lento: cada cuadro tarda ~60 ms (unos 16 FPS)
    await page.addInitScript(() => {
      window.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 60)
      window.cancelAnimationFrame = (id) => clearTimeout(id)
    })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-paisaje', 'completo')
    await page.getByRole('radio', { name: /Lluvia/ }).click() // el uso sigue mientras se mide
    await expect(page.locator('html')).toHaveAttribute('data-paisaje', 'liviano', { timeout: 8000 })
    // sin animaciones ni desenfoque, y la mitad de las gotas
    const garua = page.locator('.escena__garua').first()
    expect(await garua.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
    expect(await page.locator('.mundo [filter]').first().evaluate((el) => getComputedStyle(el).filter)).toBe('none')
    // no interrumpe: el clima elegido sigue y no aparece ningún diálogo
    await expect(page.getByRole('radio', { name: /Lluvia/ })).toBeChecked()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // y queda anotado por qué, en «Lo que sabe de ti»
    const perfil = await page.evaluate(() => JSON.parse(localStorage.getItem('clima-interior:perfil')))
    expect(perfil.aprendido.paisajeLiviano).toBe(true)
    expect(perfil.cambios.at(-1).fuente).toMatch(/cuadros por segundo/)
  })

  test('el modo liviano se recuerda al volver a abrir la app', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('clima-interior:perfil', JSON.stringify({
        primerUso: { completo: true, edad: 'adulto' }, preferencias: { tema: 'claro' }, aprendido: { paisajeLiviano: true },
      }))
    })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-paisaje', 'liviano')
    await page.getByRole('radio', { name: /Lluvia/ }).click()
    const gotas = page.locator('.mundo__lluvia path')
    const visibles = await gotas.evaluateAll((g) => g.filter((el) => getComputedStyle(el).display !== 'none').length)
    expect(visibles).toBeLessThan(await gotas.count())
  })
})

test.describe('paisaje que evoluciona (RF-22, HU-08)', () => {
  test('tras tres días soleados el paisaje se vuelve cálido, se recuerda y se puede apagar', async ({ page }) => {
    await page.addInitScript(() => {
      // se siembra una sola vez (la recarga de la prueba no debe pisar lo guardado)
      if (sessionStorage.getItem('sembrado')) return
      sessionStorage.setItem('sembrado', '1')
      const dia = (fecha) => ({ fecha, hora: '20:00', clima: 'soleado', emocion_declarada: null, emocion_inferida: null, transcripcion: null })
      localStorage.setItem('clima-interior:perfil', JSON.stringify({
        primerUso: { completo: true, edad: 'adulto' }, preferencias: { tema: 'claro' }, registros: [dia('2026-11-20'), dia('2026-11-21')],
      }))
    })
    await page.goto('/')
    const velo = page.locator('.mundo__tono')
    await expect(velo).toHaveCount(0)
    await page.getByRole('radio', { name: /Soleado/ }).click()
    await page.getByRole('button', { name: 'Guardar así' }).click()
    await page.getByRole('heading', { name: 'Tu día quedó guardado' }).waitFor()
    await expect(velo.first()).toBeAttached()
    // HU-08 Esc. 2: al cerrar y reabrir, el perfil conserva la paleta
    await page.reload()
    await expect(velo.first()).toBeAttached()
    // «Lo que sabe de ti» dice qué cambió y de dónde salió
    await page.getByRole('button', { name: 'Perfil', exact: true }).click()
    await page.getByRole('button', { name: /Lo que sabe de ti/ }).click()
    const interruptor = page.getByRole('switch', { name: /Preferencias del paisaje/ })
    await expect(interruptor).toContainText('Tu paisaje se ve más cálido')
    await expect(page.getByText('Tu paisaje se volvió más cálido')).toBeVisible()
    await expect(page.getByText(/Tu cielo fue «Soleado» en 3 de tus últimos 3 días/)).toBeVisible()
    // apagarlo devuelve los colores de siempre
    await interruptor.click()
    await expect(interruptor).toHaveAttribute('aria-checked', 'false')
    await page.getByRole('button', { name: 'Inicio', exact: true }).click()
    await expect(page.getByRole('radio', { name: /Soleado/ })).toBeVisible()
    await expect(velo).toHaveCount(0)
  })
})

test.describe('paisaje del día como fondo de pantalla (RF-44, HU-32)', () => {
  // Se cuenta cada imagen que la app genera, para probar que nunca lo hace por su cuenta
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.__imagenes = 0
      const original = HTMLCanvasElement.prototype.toBlob
      HTMLCanvasElement.prototype.toBlob = function (...a) { window.__imagenes++; return original.apply(this, a) }
      // el navegador de pruebas no comparte archivos: se descarga
      Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true })
    })
  })

  async function diaGuardado(page) {
    await page.goto('/')
    await page.getByRole('radio', { name: /Lluvia/ }).click()
    await page.getByRole('button', { name: /Escribir/ }).first().click()
    await page.getByRole('textbox').fill('Hablé con Rocío de mi secreto del trabajo')
    await page.getByRole('button', { name: 'Listo' }).click()
    await page.getByRole('button', { name: 'No sé, guardar igual' }).click()
    const ahoraNo = page.getByRole('button', { name: 'Ahora no' })
    if (await ahoraNo.isVisible()) await ahoraNo.click()
    await page.getByRole('button', { name: 'Hasta mañana' }).click()
    await page.getByRole('button', { name: /Historial/ }).click()
    await page.locator('.calendario button').first().click()
  }

  test('lo pido: se descarga un PNG del tamaño de la pantalla del celular, sin texto del diario', async ({ page }) => {
    await diaGuardado(page)
    const boton = page.getByRole('button', { name: 'Poner como fondo del día' })
    const caja = await boton.boundingBox()
    expect(caja.height).toBeGreaterThanOrEqual(44)
    const [descarga] = await Promise.all([page.waitForEvent('download'), boton.click()])
    expect(descarga.suggestedFilename()).toMatch(/^clima-interior-fondo-\d{4}-\d{2}-\d{2}\.png$/)
    expect(descarga.suggestedFilename()).not.toMatch(/Roc|secreto/i)
    const png = await (await import('node:fs/promises')).readFile(await descarga.path())
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    const ancho = png.readUInt32BE(16)
    const alto = png.readUInt32BE(20)
    const { w, h, dpr } = await page.evaluate(() => ({ w: screen.width, h: screen.height, dpr: devicePixelRatio }))
    expect(ancho).toBe(Math.round(Math.min(w, h) * dpr))
    expect(alto).toBe(Math.round(Math.max(w, h) * dpr))
    await expect(page.getByRole('status').filter({ hasText: 'la imagen quedó en tus descargas' })).toBeVisible()
  })

  test('no lo pido: la app no genera ninguna imagen por su cuenta', async ({ page }) => {
    await diaGuardado(page)
    await expect(page.getByRole('button', { name: 'Poner como fondo del día' })).toBeVisible()
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => window.__imagenes)).toBe(0)
  })
})
