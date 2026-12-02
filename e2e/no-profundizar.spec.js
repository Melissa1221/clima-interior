// RF-34 · HU-22 Esc. 1 (S28): «No quiero profundizar» guarda un registro mínimo y no aparecen más preguntas.
import { test, expect } from './base.js'
import { leerPerfil } from './ayuda.js'

async function hastaLasEmociones(page, texto) {
  await page.goto('/')
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  await page.getByRole('button', { name: /Escribir/ }).first().click()
  await page.getByRole('textbox').fill(texto)
  await page.getByRole('button', { name: 'Listo' }).click()
  await page.getByText('Toca las nubes que sientes tuyas').waitFor()
}

test('guarda el día con lo mínimo, sin reflexión ni preguntas y con cielo neutro', async ({ page }) => {
  await hastaLasEmociones(page, 'Hoy fue un día pesado y no tengo ganas de hablar')
  const boton = page.getByRole('button', { name: 'No quiero profundizar' })
  await expect(boton).toBeVisible()
  await boton.click()

  await expect(page.getByRole('heading', { name: 'Tu día quedó guardado' })).toBeVisible()
  await expect(page.getByText('Sin más preguntas por hoy')).toBeVisible()
  await expect(page.locator('svg.mundo').first()).toHaveAttribute('data-clima', 'neutral')
  // Nada más que responder: ni reflexión, ni oferta de respiro, ni la tarjeta de ajustes
  await expect(page.locator('.reflexion')).toHaveCount(0)
  await expect(page.getByText('¿Quieres un respiro?')).toHaveCount(0)
  await expect(page.getByText('¿Te acomodo algo?')).toHaveCount(0)
  for (const nombre of ['Sí, puede ser', 'Necesito un respiro', 'Más corto', 'Escuchar la reflexión']) {
    await expect(page.getByRole('button', { name: nombre })).toHaveCount(0)
  }

  const { registros } = await leerPerfil(page)
  expect(registros).toHaveLength(1)
  expect(registros[0]).toMatchObject({ clima: 'lluvia', emocion_declarada: null, emocion_inferida: null })

  await page.getByRole('button', { name: 'Hasta mañana' }).click()
  await expect(page.getByRole('radio', { name: /Lluvia/ })).toBeVisible()
})

test('tampoco pregunta por una trampa de pensamiento', async ({ page }) => {
  await hastaLasEmociones(page, 'seguro que voy a jalar el parcial')
  await page.getByRole('button', { name: 'No quiero profundizar' }).click()
  await expect(page.getByRole('heading', { name: 'Tu día quedó guardado' })).toBeVisible()
  await expect(page.getByText('¿Puede ser que')).toHaveCount(0)
  expect((await leerPerfil(page)).trampasConfirmadas ?? []).toEqual([])
})
