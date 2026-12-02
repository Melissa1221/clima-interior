// RNF-08 · HU-17: todo aviso sonoro o vibrado tiene su texto visible en menos de 1 s.
// Se espían la vibración, la voz (speechSynthesis) y los sonidos (WebAudio) y se mide, en el navegador,
// cuánto tarda en verse el texto equivalente desde que empezó el aviso.
import { test, expect } from './base.js'
import { microfonoFalso, hablar } from './ayuda.js'

const LIMITE_MS = 1000

async function espiarAvisos(page) {
  await page.addInitScript(() => {
    window.__avisos = []
    const anotar = (tipo, texto) => window.__avisos.push({ tipo, texto, t: performance.now() })
    Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: () => { anotar('vibra'); return true } })
    if (window.speechSynthesis) {
      window.speechSynthesis.speak = (u) => anotar('voz', u.text)
      window.speechSynthesis.cancel = () => {}
    }
    const iniciar = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...a) { anotar('sonido'); return iniciar.apply(this, a) }
  })
}

const conPreferencias = (page, preferencias) => page.addInitScript((p) => {
  localStorage.setItem('clima-interior:perfil', JSON.stringify({ primerUso: { completo: true, edad: 'adulto' }, preferencias: { tema: 'claro', ...p } }))
}, preferencias)

// Espera el aviso y su texto; devuelve los ms entre el aviso y el primer cuadro en que el texto se ve.
// En la voz, el texto esperado es lo que se dijo.
async function latencia(page, tipo, texto, timeout = 5000) {
  const r = await page.waitForFunction(({ tipo, texto }) => {
    const ev = window.__avisos.find((a) => a.tipo === tipo)
    if (!ev) return false
    const buscado = (texto ?? ev.texto ?? '').replace(/\s+/g, ' ').trim()
    const contiene = (e) => (e.innerText ?? '').replace(/\s+/g, ' ').includes(buscado)
    const visible = [...document.querySelectorAll('body *')].some((e) => {
      if (!contiene(e) || [...e.children].some(contiene)) return false
      const r = e.getBoundingClientRect()
      const s = getComputedStyle(e)
      return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && Number(s.opacity) > 0
    })
    return visible && { ms: performance.now() - ev.t, texto: buscado }
  }, { tipo, texto }, { polling: 'raf', timeout })
  return r.jsonValue()
}

test.beforeEach(async ({ page }) => {
  await espiarAvisos(page)
  await microfonoFalso(page)
})

test('el micrófono bloqueado vibra y lo dice en texto', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => { window.__micFalla = true })
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  await hablar(page)
  const { ms } = await latencia(page, 'vibra', 'El micrófono está bloqueado')
  expect(ms).toBeLessThan(LIMITE_MS)
})

test('la pista de los 12 s de silencio se oye, vibra y se lee', async ({ page }) => {
  test.setTimeout(45_000)
  await page.goto('/')
  await page.evaluate(() => { window.__dictado = '' })
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  await hablar(page)
  const voz = await latencia(page, 'voz', undefined, 20_000)
  expect(voz.texto).toMatch(/^¿Sigues ahí\?/)
  expect(voz.ms).toBeLessThan(LIMITE_MS)
  const vibra = await latencia(page, 'vibra', '¿Sigues ahí?')
  expect(vibra.ms).toBeLessThan(LIMITE_MS)
})

test('describir el clima en voz muestra el subtítulo y el sonido tiene su texto', async ({ page }) => {
  await conPreferencias(page, { describirEnVoz: true })
  await page.goto('/')
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  const voz = await latencia(page, 'voz')
  expect(voz.texto).toBe('Lluvia suave y constante, nubes bajas.')
  expect(voz.ms).toBeLessThan(LIMITE_MS)
  await expect(page.locator('.subtitulo')).toHaveText('Lluvia suave y constante, nubes bajas.')
  const sonido = await latencia(page, 'sonido', 'Lluvia suave y constante, nubes bajas.')
  expect(sonido.ms).toBeLessThan(LIMITE_MS)
})

test('el subtítulo no repite lo que ya está en pantalla (la reflexión)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: /Soleado/ }).click()
  await page.getByRole('button', { name: /Escribir/ }).first().click()
  await page.getByRole('textbox').fill('Me reí mucho con mis amigas')
  await page.getByRole('button', { name: 'Listo' }).click()
  await page.getByRole('button', { name: 'No sé, guardar igual' }).click()
  await page.getByRole('button', { name: 'Escuchar la reflexión' }).click()
  const voz = await latencia(page, 'voz')
  expect(voz.ms).toBeLessThan(LIMITE_MS)
  await expect(page.locator('.subtitulo')).toHaveCount(0)
})

test('«Ayuda ya» vibra y muestra la pantalla de apoyo', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Ayuda ya/ }).click()
  const { ms } = await latencia(page, 'vibra', 'Mereces apoyo ahora mismo')
  expect(ms).toBeLessThan(LIMITE_MS)
})

test('exportar sin registros vibra y avisa en texto', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Perfil', exact: true }).click()
  await page.getByRole('button', { name: /Mis datos/ }).click()
  await page.getByRole('button', { name: 'Generar PDF' }).click()
  const { ms } = await latencia(page, 'vibra', 'No hay registros en esas fechas')
  expect(ms).toBeLessThan(LIMITE_MS)
})

test('eliminar los datos vibra y lo confirma en texto', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Perfil', exact: true }).click()
  await page.getByRole('button', { name: /Mis datos/ }).click()
  await page.getByRole('button', { name: /Eliminar todos mis datos/ }).click()
  await page.getByLabel('Escribe BORRAR para confirmar').fill('BORRAR')
  await page.getByRole('button', { name: 'Eliminar todo' }).click()
  const { ms } = await latencia(page, 'vibra', 'Tus datos se eliminaron')
  expect(ms).toBeLessThan(LIMITE_MS)
})

test('el respiro con movimiento reducido vibra y dice la guía, que se ve en pantalla', async ({ page }) => {
  await conPreferencias(page, { movimientoReducido: true, describirEnVoz: true })
  await page.goto('/')
  await page.getByRole('button', { name: 'Necesito un respiro' }).click()
  const voz = await latencia(page, 'voz', undefined, 8000)
  expect(voz.ms).toBeLessThan(LIMITE_MS)
  const vibra = await latencia(page, 'vibra', voz.texto)
  expect(vibra.ms).toBeLessThan(LIMITE_MS)
})
