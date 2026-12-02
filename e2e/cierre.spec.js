// Ritual de cierre (RF-30, HU-14 «Cerrar mi día con calma»): opcional, breve y siempre con «Saltar».
import { test, expect } from './base.js'
import { leerPerfil } from './ayuda.js'

// Hora fija del teléfono (el ritual se ofrece desde el inicio solo de noche)
const NOCHE = new Date('2026-12-02T21:00:00')
const MANANA = new Date('2026-12-02T10:00:00')

async function guardarConRelato(page, texto = 'Hoy tuve parcial de cálculo. El parcial fue largo y luego cociné con mi hermana.') {
  await page.getByRole('radio', { name: /Nublado/ }).click()
  await page.getByRole('button', { name: /Escribir/ }).first().click()
  await page.getByRole('textbox').fill(texto)
  await page.getByRole('button', { name: 'Listo' }).click()
  await page.getByRole('button', { name: 'No sé, guardar igual' }).click()
  await page.getByRole('heading', { name: 'Tu día quedó guardado' }).waitFor()
}
// Avanza el reloj de a poco para que React registre cada temporizador de la exhalación
async function pasar(page, segundos) {
  for (let s = 0; s < segundos; s += 2) await page.clock.runFor(2000)
}
const sinScrollHorizontal = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('camino feliz: tres palabras, exhalación guiada y frase de cierre (HU-14 Esc. 1)', async ({ page }) => {
  await page.clock.install({ time: MANANA })
  await page.goto('/')
  await guardarConRelato(page)
  await page.getByRole('button', { name: 'Terminar por hoy' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Cerremos tu día con calma' })).toBeFocused()
  const palabras = page.getByRole('list', { name: 'Tu día en tres palabras' }).getByRole('listitem')
  await expect(palabras).toHaveCount(3)
  await expect(palabras.first()).toHaveText('parcial')
  await expect(page.getByText('Tu día quedó guardado solo en este teléfono.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Saltar' })).toBeVisible()

  await page.getByRole('button', { name: 'Exhalar juntos' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Inhala…' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Saltar' })).toBeVisible()
  await pasar(page, 4)
  await expect(page.getByRole('heading', { level: 1, name: 'Exhala…' })).toBeVisible()
  await pasar(page, 28)

  await expect(page.getByRole('heading', { level: 1, name: 'Tu día queda cerrado' })).toBeVisible()
  await expect(page.locator('.escena__garua[data-estado="dormida"]')).toBeVisible()
  await expect(page.locator('main')).not.toContainText(/racha|deberías|fallaste/i)
  await page.getByRole('button', { name: 'Hasta mañana' }).click()
  await expect(page.getByRole('heading', { name: 'Elige tu cielo de hoy' })).toBeVisible()
  expect((await leerPerfil(page)).cierre).toEqual({ fecha: '2026-12-02', paso: 'hecho' })
})

test('«Saltar» sale del ritual en un toque y hoy no se vuelve a ofrecer', async ({ page }) => {
  await page.clock.install({ time: NOCHE })
  await page.goto('/')
  await guardarConRelato(page)
  await page.getByRole('button', { name: 'Terminar por hoy' }).click()
  await page.getByRole('button', { name: 'Saltar' }).click()
  await expect(page.getByRole('heading', { name: 'Elige tu cielo de hoy' })).toBeVisible()
  await expect(page.getByRole('button', { name: /cerrar (mi|tu) día/i })).toHaveCount(0)
})

test('cierro a medias: el paso queda guardado y al volver termino el ritual (HU-14 Esc. 2)', async ({ page }) => {
  await page.clock.install({ time: MANANA })
  await page.goto('/')
  await guardarConRelato(page)
  await page.getByRole('button', { name: 'Terminar por hoy' }).click()
  await page.getByRole('button', { name: 'Exhalar juntos' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Inhala…' })).toBeVisible()
  expect((await leerPerfil(page)).cierre).toEqual({ fecha: '2026-12-02', paso: 'exhalar' })

  await page.reload() // cerrar y volver a abrir la app
  const retomar = page.getByRole('button', { name: 'Terminar de cerrar tu día' })
  await expect(retomar).toBeVisible()
  await retomar.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Inhala…' })).toBeVisible()

  // la X («Salir por ahora») tampoco lo da por hecho
  await page.getByRole('button', { name: 'Salir por ahora' }).click()
  await expect(page.getByRole('button', { name: 'Terminar de cerrar tu día' })).toBeVisible()
})

test('desde el inicio solo se ofrece de noche y con el día ya guardado', async ({ page }) => {
  await page.clock.install({ time: NOCHE })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Cerrar mi día con calma' })).toHaveCount(0)
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  await page.getByRole('button', { name: 'Guardar así' }).click()
  const ahoraNo = page.getByRole('button', { name: 'Ahora no' })
  if (await ahoraNo.isVisible()) await ahoraNo.click()
  await page.getByRole('button', { name: 'Hasta mañana' }).click()
  await page.getByRole('button', { name: 'Cerrar mi día con calma' }).click()
  // sin relato: las palabras salen del clima
  await expect(page.getByRole('list', { name: /Tu día en/ })).toContainText('lluvia')
})

test('de día no se ofrece desde el inicio, aunque ya guardaste', async ({ page }) => {
  await page.clock.install({ time: MANANA })
  await page.goto('/')
  await page.getByRole('radio', { name: /Nublado/ }).click()
  await page.getByRole('button', { name: 'Guardar así' }).click()
  await page.getByRole('button', { name: 'Hasta mañana' }).click()
  await expect(page.getByRole('heading', { name: 'Elige tu cielo de hoy' })).toBeVisible()
  await expect(page.getByRole('button', { name: /cerrar (mi|tu) día/i })).toHaveCount(0)
})

test('con movimiento reducido Garúa no cambia de tamaño ni el paisaje se anima', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install({ time: MANANA })
  await page.goto('/')
  await guardarConRelato(page)
  await page.getByRole('button', { name: 'Terminar por hoy' }).click()
  await page.getByRole('button', { name: 'Exhalar juntos' }).click()
  const nube = page.locator('.cierre__respiro .respiro__nube')
  const antes = await nube.evaluate((el) => el.style.transform)
  await pasar(page, 4)
  await expect(page.getByRole('heading', { level: 1, name: 'Exhala…' })).toBeVisible()
  expect(await nube.evaluate((el) => el.style.transform)).toBe(antes)
  await expect(page.locator('.cierre__respiro [data-estado="inhala"]')).toBeVisible()
  const animacion = await page.locator('.escena--cierre > .mundo').evaluate((el) => getComputedStyle(el).animationName)
  expect(animacion).toBe('none')
})

test('a 320 px no hay scroll horizontal y «Saltar» mide 44 px o más', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.clock.install({ time: MANANA })
  await page.goto('/')
  await guardarConRelato(page, 'Conversamos largamente con compañeras sobre interdisciplinariedad y responsabilidades extracurriculares.')
  await page.getByRole('button', { name: 'Terminar por hoy' }).click()
  for (const siguiente of ['Exhalar juntos', null]) {
    expect(await sinScrollHorizontal(page)).toBeLessThanOrEqual(0)
    const saltar = await page.getByRole('button', { name: 'Saltar' }).boundingBox()
    expect(Math.min(saltar.width, saltar.height)).toBeGreaterThanOrEqual(44)
    if (siguiente) await page.getByRole('button', { name: siguiente }).click()
  }
  await pasar(page, 32)
  await expect(page.getByRole('heading', { level: 1, name: 'Tu día queda cerrado' })).toBeVisible()
  expect(await sinScrollHorizontal(page)).toBeLessThanOrEqual(0)
})
