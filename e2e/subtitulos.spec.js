// RF-09 · HU-17: mientras se lee la reflexión en voz alta, la palabra que suena se resalta sobre el paisaje.
// El navegador de pruebas no tiene voz: se reemplaza speechSynthesis por uno falso que avisa cada palabra
// (onboundary) o que no avisa nada, para probar también el avance estimado.
import { test, expect } from './base.js'

async function vozFalsa(page, { limites = true, sinVoz = false } = {}) {
  await page.addInitScript(({ limites, sinVoz }) => {
    if (sinVoz) {
      delete window.speechSynthesis
      Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true })
      return
    }
    class Utterance { constructor(t) { this.text = t } }
    const relojes = []
    window.__dicho = []
    const voz = {
      cancel() { relojes.splice(0).forEach(clearTimeout) },
      speak(u) {
        window.__dicho.push(u.text)
        const palabras = [...u.text.matchAll(/\S+/g)]
        relojes.push(setTimeout(() => u.onstart?.(), 50))
        palabras.forEach((m, i) => {
          if (limites) relojes.push(setTimeout(() => u.onboundary?.({ name: 'word', charIndex: m.index }), 100 + i * 350))
        })
        relojes.push(setTimeout(() => u.onend?.(), 200 + palabras.length * 350))
      },
    }
    Object.defineProperty(window, 'speechSynthesis', { value: voz, configurable: true })
    window.SpeechSynthesisUtterance = Utterance
  }, { limites, sinVoz })
}

async function hastaGuardado(page) {
  await page.goto('/')
  await page.getByRole('radio', { name: /Nublado/ }).click()
  await page.getByRole('button', { name: /Escribir/ }).first().click()
  await page.getByRole('textbox').fill('Mucho tráfico y estuve cansada')
  await page.getByRole('button', { name: 'Listo' }).click()
  await page.getByRole('button', { name: 'No sé, guardar igual' }).click()
  await page.getByRole('heading', { name: 'Tu día quedó guardado' }).waitFor()
  return page.locator('.reflexion').evaluate((el) => el.textContent.trim())
}

const leida = (page) => page.locator('.reflexion .palabra--leida')

test('con onboundary, el subtítulo sigue palabra por palabra lo que dice la voz (HU-17 Esc. 1)', async ({ page }) => {
  await vozFalsa(page)
  const reflexion = await hastaGuardado(page)
  const palabras = reflexion.split(/\s+/)
  await page.getByRole('button', { name: 'Escuchar la reflexión' }).click()
  // aparece en menos de 1 s
  await expect(leida(page)).toHaveText(palabras[0], { timeout: 1000 })
  await expect(leida(page)).toHaveText(palabras[2])
  await expect(leida(page)).toHaveCount(1)
  expect(await page.evaluate(() => window.__dicho)).toEqual([reflexion])
  // el texto no cambia mientras se lee: el lector de pantalla y quien lee ven lo mismo
  expect(await page.locator('.reflexion').evaluate((el) => el.textContent.trim())).toBe(reflexion)
  // al terminar, sin resalte y con el texto completo
  await expect(leida(page)).toHaveCount(0, { timeout: palabras.length * 400 + 2000 })
  await expect(page.locator('.reflexion')).toHaveText(reflexion)
})

test('sin onboundary, el subtítulo avanza por tiempo estimado', async ({ page }) => {
  await vozFalsa(page, { limites: false })
  const reflexion = await hastaGuardado(page)
  const palabras = reflexion.split(/\s+/)
  await page.getByRole('button', { name: 'Escuchar la reflexión' }).click()
  await expect(leida(page)).toHaveText(palabras[0], { timeout: 1000 })
  await expect(leida(page)).not.toHaveText(palabras[0], { timeout: 3000 })
})

test('si no hay voz en el navegador, la reflexión sigue completa como texto (HU-17 Esc. 3)', async ({ page }) => {
  await vozFalsa(page, { sinVoz: true })
  const reflexion = await hastaGuardado(page)
  await page.getByRole('button', { name: 'Escuchar la reflexión' }).click()
  await expect(leida(page)).toHaveCount(0)
  await expect(page.locator('.reflexion')).toHaveText(reflexion)
})
