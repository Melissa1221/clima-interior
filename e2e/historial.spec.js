// Historial y detalle del día.
import { test, expect } from './base.js'

test('dos registros el mismo día cuentan como un día y el detalle muestra los dos (A3)', async ({ page }) => {
  await page.goto('/')
  for (const clima of ['Lluvia', 'Soleado']) {
    await page.getByRole('radio', { name: new RegExp(clima) }).click()
    await page.getByRole('button', { name: 'Guardar así' }).click()
    const ahoraNo = page.getByRole('button', { name: 'Ahora no' })
    if (await ahoraNo.isVisible()) await ahoraNo.click()
    await page.getByRole('button', { name: 'Hasta mañana' }).click()
  }
  await page.getByRole('button', { name: /Historial/ }).click()
  await expect(page.getByText('1 día registrado')).toBeVisible()
  const dia = page.locator('.calendario button')
  await expect(dia).toHaveCount(1)
  await expect(dia).toHaveAttribute('aria-label', /despejado/)
  await expect(dia).toHaveAttribute('aria-label', /2 registros/)
  await dia.click()
  await expect(page.getByText('2 registros este día')).toBeVisible()
  await expect(page.locator('.detalle__registro')).toHaveCount(2)
  await expect(page.locator('.detalle__registro').first()).toContainText('Lluvia')
  await expect(page.locator('.detalle__registro').last()).toContainText('Soleado')
})

test('el historial de ejemplo no mezcla tus respiros reales (M1)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('clima-interior:perfil', JSON.stringify({
    primerUso: { completo: true, edad: 'adulto' }, preferencias: { tema: 'claro' },
    registros: [{ fecha: new Date().toLocaleDateString('en-CA'), hora: '10:00', clima: 'nublado', emocion_declarada: null }],
    refugios: [{ fecha: new Date().toLocaleDateString('en-CA'), tecnica: 'respirar', antes: 'lluvia', despues: 'nublado', segundos: 60 }],
  })))
  await page.goto('/')
  await page.getByRole('button', { name: /Historial/ }).click()
  await expect(page.getByRole('heading', { name: 'Lo que te ayudó' })).toBeVisible()
  await page.getByRole('button', { name: /ejemplo/i }).click()
  await expect(page.getByText(/datos simulados/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Lo que te ayudó' })).toHaveCount(0)
})

test('los días del calendario miden 44 px o más a 375 px (B3)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.getByRole('button', { name: /Historial/ }).click()
  await page.getByRole('button', { name: 'Mirar 30 días de ejemplo' }).click()
  const tamanos = await page.$$eval('.calendario .dia__cielo', (els) => els.map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)))
  expect(Math.min(...tamanos)).toBeGreaterThanOrEqual(44)
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(desborde).toBeLessThanOrEqual(0)
})

test('tocar un día vacío responde en vez de no hacer nada (B8)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: /Nublado/ }).click()
  await page.getByRole('button', { name: 'Guardar así' }).click()
  await page.getByRole('button', { name: 'Hasta mañana' }).click()
  await page.getByRole('button', { name: /Historial/ }).click()
  await page.locator('.dia__cielo--vacio').first().click()
  await expect(page.getByRole('status').filter({ hasText: 'sin registro' })).toBeVisible()
})

test('la cabecera del historial no se parte en dos líneas a 375 px (B14)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.getByRole('radio', { name: /Nublado/ }).click()
  await page.getByRole('button', { name: 'Guardar así' }).click()
  await page.getByRole('button', { name: 'Hasta mañana' }).click()
  await page.getByRole('button', { name: /Historial/ }).click()
  for (const sel of ['.historial__cabeza .etiqueta-sm', '.historial__alternar']) {
    const lineas = await page.locator(sel).evaluate((el) => {
      const r = document.createRange()
      r.selectNodeContents(el)
      return new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.bottom))).size
    })
    expect(lineas).toBe(1)
    const cortado = await page.locator(sel).evaluate((el) => el.scrollWidth > el.clientWidth + 1)
    expect(cortado).toBe(false)
  }
  await page.getByRole('button', { name: 'Ver ejemplo' }).click()
  await expect(page.getByRole('button', { name: 'Mis registros' })).toBeVisible()
})

// RF-17 / RF-43: patrones descriptivos y «Tu cielo de la semana», solo con 3 días o más
const haceDias = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA') }
async function sembrar(page, registros) {
  await page.addInitScript((regs) => localStorage.setItem('clima-interior:perfil', JSON.stringify({
    primerUso: { completo: true, edad: 'adulto' }, preferencias: { tema: 'claro' }, registros: regs,
  })), registros)
}
const reg = (n, clima, emocion = ['calma']) => ({ fecha: haceDias(n), hora: '21:00', clima, emocion_declarada: emocion, transcripcion: null })

test('con 2 días no se inventan patrones: dice cuántos faltan, sin presión (HU-07 Esc. 2)', async ({ page }) => {
  await sembrar(page, [reg(0, 'niebla'), reg(1, 'niebla')])
  await page.goto('/')
  await page.getByRole('button', { name: /Historial/ }).click()
  const patrones = page.getByRole('region', { name: 'Tus patrones' })
  await expect(patrones).toContainText('falta 1 día')
  await expect(patrones).toContainText('Sin apuro')
  await expect(patrones.locator('.patron')).toHaveCount(0)
  const semana = page.getByRole('region', { name: 'Tu cielo de la semana' })
  await expect(semana.locator('.semana-cielo li')).toHaveCount(7)
  await expect(semana).toContainText('Van 2')
  await expect(page.locator('main')).not.toContainText(/racha/i)
})

test('con 3 días aparecen los patrones y la semana; cada patrón enlaza sus días (HU-07 Esc. 1, HU-31)', async ({ page }) => {
  await sembrar(page, [reg(0, 'niebla'), reg(1, 'niebla'), reg(3, 'lluvia')])
  await page.goto('/')
  await page.getByRole('button', { name: /Historial/ }).click()
  const semana = page.getByRole('region', { name: 'Tu cielo de la semana' })
  await expect(semana).toContainText('Esta semana lo que más se repitió fue la niebla: 2 de 3 días con registro.')
  // el día sin registro se ve despejado, sin reproches
  await expect(semana.getByText(/sin registro, cielo despejado/).first()).toBeAttached()
  const patrones = page.getByRole('region', { name: 'Tus patrones' })
  await expect(patrones).toContainText('La palabra que más elegiste es «calma»: en 3 días.')
  await expect(patrones).toContainText('no un diagnóstico')
  const dias = patrones.locator('.patron').first().getByRole('button')
  await expect(dias).toHaveCount(3)
  await dias.last().click()
  await expect(page.locator('.detalle__registro')).toHaveCount(1)
})

test('el ejemplo muestra «los lunes aparece más lluvia», sin juicios (HU-31 Esc. 1)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Historial/ }).click()
  await page.getByRole('button', { name: 'Mirar 30 días de ejemplo' }).click()
  const patrones = page.getByRole('region', { name: 'Tus patrones' })
  await expect(patrones).toContainText('Los lunes aparece más lluvia')
  await expect(patrones).not.toContainText(/mejor|peor|racha|deberías/i)
  await expect(page.getByRole('region', { name: 'Tu cielo de la semana' })).toContainText('Esta semana')
})

test('patrones y semana caben a 320 px y sus días miden 44 px o más', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await page.getByRole('button', { name: /Historial/ }).click()
  await page.getByRole('button', { name: 'Mirar 30 días de ejemplo' }).click()
  await page.getByRole('region', { name: 'Tus patrones' }).scrollIntoViewIfNeeded()
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(desborde).toBeLessThanOrEqual(0)
  const tamanos = await page.$$eval('.chip-dia', (els) => els.map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)))
  expect(tamanos.length).toBeGreaterThan(0)
  expect(Math.min(...tamanos)).toBeGreaterThanOrEqual(44)
})
