// RNF-12 · HU-23 Esc. 2: cero datos sensibles en logs. Un relato con un canario único recorre el check-in, la sala y
// el historial; el canario solo puede quedar en el diario local. (Con la IA en internet, el único camino permitido es
// POST /api/reflexion: lo prueba ia-remota.spec.js, que corre con ese proveedor.)
import { test, expect } from './base.js'
import { checkinEscrito } from './ayuda.js'
import { escanear, nuevoCanario } from './canario.js'

for (const iaEnInternet of [false, true]) {
  test(`el relato no sale del diario local (IA en internet ${iaEnInternet ? 'permitida' : 'apagada'})`, async ({ page }) => {
    await page.addInitScript((ia) => {
      localStorage.setItem('clima-interior:perfil', JSON.stringify({
        primerUso: { completo: true, edad: 'adulto' }, preferencias: { tema: 'claro' }, privacidad: { iaEnInternet: ia }, avisos: { ia: true },
      }))
    }, iaEnInternet)
    const escaner = escanear(page)
    const canario = nuevoCanario()
    await page.goto('/')

    await checkinEscrito(page, { clima: 'Lluvia', texto: `Hoy me sentí cansada porque ${canario} no me respondió` })

    // Sala: se comparte el clima del día, nunca lo que se contó
    await page.getByRole('button', { name: 'Sala', exact: true }).click()
    await page.getByRole('button', { name: 'Crear una sala' }).click()
    await page.getByRole('button', { name: 'Permitir compartir mi clima' }).click()
    await page.getByRole('button', { name: /Compartir mi clima de hoy/ }).click()
    await expect(page.locator('.mi-clima')).toContainText('Compartes')

    // Historial y detalle del día: ahí sí se ve lo que contó (es su diario)
    await page.getByRole('button', { name: /Historial/ }).click()
    await page.locator('.calendario button').last().click()
    await expect(page.getByText(canario)).toBeVisible()

    const { donde, enElDiario } = await escaner.fugas(canario)
    expect(enElDiario).toBe(true)
    expect(donde).toEqual([])
    // Con la IA simulada (no sale a internet) no hay ninguna petición a la IA
    expect(escaner.peticiones.filter((p) => p.url.includes('/api/reflexion'))).toEqual([])
  })
}

test('«Mirar un pensamiento» no guarda ni deja salir el texto', async ({ page }) => {
  const escaner = escanear(page)
  const canario = nuevoCanario()
  await page.goto('/')
  await page.getByRole('button', { name: 'Herramientas para cuando lo necesites' }).click()
  await page.getByRole('button', { name: /Mirar un pensamiento/ }).click()
  await page.getByLabel(/Tu pensamiento/).fill(`seguro que ${canario} me va a salir mal`)
  await page.getByRole('button', { name: 'Mirar', exact: true }).click()
  await page.waitForTimeout(300)
  const { donde, enElDiario } = await escaner.fugas(canario)
  expect(enElDiario).toBe(false)
  expect(donde).toEqual([])
})
