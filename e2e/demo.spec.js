// RNF-30 · HU-26: la demo de 30 días carga en menos de 2 s, se puede modificar y «Restablecer la demo» (con
// confirmación) la devuelve a su estado inicial sin tocar el diario de la persona.
import { test, expect } from './base.js'

const MI_DIA = { fecha: '2026-11-30', hora: '21:00', clima: 'niebla', emocion_declarada: ['calma'], emocion_inferida: null, transcripcion: 'Mi día real' }
const diario = (page) => page.evaluate(() => localStorage.getItem('clima-interior:perfil'))
const primerDia = (page) => page.locator('.calendario li.dia:not(.dia--vacio)').first()
const climaDe = async (page) => (await primerDia(page).getAttribute('class')).match(/dia--(\w+)/)[1]

// Se siembra un diario propio con un día (en vez del perfil vacío de base.js) para ver que no cambia
test.use({ nuevo: true })
test.beforeEach(async ({ page }) => {
  await page.addInitScript((r) => {
    if (localStorage.getItem('clima-interior:perfil')) return
    localStorage.setItem('clima-interior:perfil', JSON.stringify({ primerUso: { completo: true, edad: 'adulto' }, preferencias: { tema: 'claro' }, registros: [r] }))
  }, MI_DIA)
})

async function abrirDemo(page) {
  await page.getByRole('button', { name: /Historial/ }).click()
  const t0 = Date.now()
  await page.getByRole('button', { name: 'Ver ejemplo' }).click()
  await expect(page.getByText('Modo demo: datos simulados')).toBeVisible()
  await expect(page.locator('.calendario li')).toHaveCount(30)
  return Date.now() - t0
}

test('la demo carga en menos de 2 s, se modifica y se restablece sin tocar el diario', async ({ page }) => {
  await page.goto('/')
  const antes = await diario(page)
  expect(await abrirDemo(page)).toBeLessThan(2000)
  const original = await climaDe(page)
  const nuevo = original === 'tormenta' ? 'Soleado' : 'Tormenta'

  // Modificar: cambiar el clima del primer día de ejemplo
  await primerDia(page).getByRole('button').click()
  const grupo = page.getByRole('radiogroup', { name: 'Clima de este día de ejemplo' })
  await expect(grupo.getByRole('radio', { checked: true })).toHaveAccessibleName(new RegExp(original, 'i'))
  await grupo.getByRole('radio', { name: nuevo }).click()
  await expect(grupo.getByRole('radio', { name: nuevo })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Volver' }).click()
  expect(await climaDe(page)).toBe(nuevo.toLowerCase())
  await expect(page.getByText('Cambiaste 1 día de la demo')).toBeVisible()

  // El cambio sigue después de recargar
  await page.reload()
  await abrirDemo(page)
  expect(await climaDe(page)).toBe(nuevo.toLowerCase())

  // Restablecer pide confirmación; «Cancelar» no cambia nada
  await page.getByRole('button', { name: 'Restablecer la demo' }).click()
  const hoja = page.getByRole('dialog', { name: '¿Restablecer la demo?' })
  await expect(hoja).toBeVisible()
  await hoja.getByRole('button', { name: 'Cancelar' }).click()
  await expect(hoja).toHaveCount(0)
  expect(await climaDe(page)).toBe(nuevo.toLowerCase())

  await page.getByRole('button', { name: 'Restablecer la demo' }).click()
  await page.getByRole('dialog', { name: '¿Restablecer la demo?' }).getByRole('button', { name: 'Restablecer', exact: true }).click()
  await expect(page.getByText('La demo volvió a como estaba al inicio')).toBeVisible()
  expect(await climaDe(page)).toBe(original)
  expect(await page.evaluate(() => localStorage.getItem('clima-interior:demo'))).toBeNull()

  // El diario de la persona no cambió
  expect(await diario(page)).toBe(antes)
  await page.getByRole('button', { name: 'Mis registros' }).click()
  await expect(page.getByText('1 día registrado')).toBeVisible()
})
