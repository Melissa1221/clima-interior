// RNF-12 · HU-23: con el proveedor de IA en internet (proxy /api/reflexion), el relato sale solo en esa petición y
// solo si la persona lo permitió. La petición se intercepta: la prueba nunca llama a un modelo real.
import { test, expect } from './base.js'
import { escanear, nuevoCanario } from './canario.js'

const RESPUESTA = { emociones: [{ nombre: 'cansancio', confianza: 0.8 }], reflexion: 'Suena a un día largo; está bien descansar.', trampas: [] }
const esLaIA = (p) => p.metodo === 'POST' && new URL(p.url).pathname === '/api/reflexion'

async function contar(page, canario) {
  await page.route('**/api/reflexion', (r) => r.fulfill({ json: RESPUESTA }))
  await page.goto('/')
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  await page.getByRole('button', { name: /Escribir/ }).first().click()
  await page.getByRole('textbox').fill(`Hoy me sentí cansada porque ${canario} no me respondió`)
  await page.getByRole('button', { name: 'Listo' }).click()
}
const guardarDia = async (page) => {
  await page.getByRole('button', { name: 'No sé, guardar igual' }).click()
  await page.getByRole('heading', { name: 'Tu día quedó guardado' }).waitFor()
}

test('IA en internet permitida: el relato sale solo en POST /api/reflexion', async ({ page }) => {
  const escaner = escanear(page)
  const canario = nuevoCanario()
  await contar(page, canario)
  await page.getByRole('button', { name: /En internet, mejor respuesta/ }).click()
  await guardarDia(page)
  await expect(page.locator('.reflexion')).toHaveText(RESPUESTA.reflexion)

  const ia = escaner.peticiones.filter(esLaIA)
  expect(ia).toHaveLength(1)
  expect(JSON.parse(ia[0].cuerpo).texto).toContain(canario)
  expect(ia[0].url).not.toContain(canario)
  const { donde, enElDiario } = await escaner.fugas(canario, { permitida: esLaIA })
  expect(enElDiario).toBe(true)
  expect(donde).toEqual([])
})

test('IA en internet rechazada: el relato no sale en ninguna petición', async ({ page }) => {
  const escaner = escanear(page)
  const canario = nuevoCanario()
  await contar(page, canario)
  await page.getByRole('button', { name: /Solo en este teléfono/ }).click()
  await guardarDia(page)

  expect(escaner.peticiones.filter(esLaIA)).toEqual([])
  const { donde, enElDiario } = await escaner.fugas(canario)
  expect(enElDiario).toBe(true)
  expect(donde).toEqual([])
})
