// RF-02 · HU-16 Esc. 1: los climas se distinguen sin color. Se dibuja el paisaje de cada clima en escala de
// grises y se comparan sus bordes (formas), no sus tonos: un cambio solo de color no deja bordes nuevos.
import { test, expect } from './base.js'

const CLIMAS = ['Soleado', 'Nublado', 'Lluvia', 'Tormenta', 'Niebla']

// Rasteriza el SVG del paisaje en escala de grises y devuelve el mapa de bordes del cielo (Sobel sobre la luminancia)
async function bordesDelCielo(page) {
  return page.evaluate(async () => {
    const svg = document.querySelector('.escena--inicio svg.mundo')
    const [, , ancho, alto] = svg.getAttribute('viewBox').split(' ').map(Number)
    const copia = svg.cloneNode(true)
    copia.setAttribute('width', ancho)
    copia.setAttribute('height', alto)
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copia)], { type: 'image/svg+xml' }))
    const img = new Image()
    await new Promise((ok, mal) => { img.onload = ok; img.onerror = mal; img.src = url })
    const lienzo = Object.assign(document.createElement('canvas'), { width: ancho, height: alto })
    const ctx = lienzo.getContext('2d')
    ctx.filter = 'grayscale(1)'
    ctx.drawImage(img, 0, 0)
    URL.revokeObjectURL(url)
    const cielo = 260 // el horizonte de Inicio está en 280: solo el cielo, sin lomas ni flores
    const { data } = ctx.getImageData(0, 0, ancho, cielo)
    const gris = (x, y) => data[(y * ancho + x) * 4]
    const bordes = []
    for (let y = 1; y < cielo - 1; y++) {
      for (let x = 1; x < ancho - 1; x++) {
        const gx = gris(x + 1, y - 1) + 2 * gris(x + 1, y) + gris(x + 1, y + 1) - gris(x - 1, y - 1) - 2 * gris(x - 1, y) - gris(x - 1, y + 1)
        const gy = gris(x - 1, y + 1) + 2 * gris(x, y + 1) + gris(x + 1, y + 1) - gris(x - 1, y - 1) - 2 * gris(x, y - 1) - gris(x + 1, y - 1)
        bordes.push(Math.hypot(gx, gy) > 60 ? 1 : 0)
      }
    }
    return bordes
  })
}

const formas = (page) => page.locator('.escena--inicio svg.mundo').evaluate((s) => ({
  sol: s.dataset.sol, nubes: Number(s.dataset.nubes), viento: Number(s.dataset.viento), lluvia: s.dataset.lluvia, niebla: s.dataset.niebla,
}))

test('cada clima se distingue en escala de grises por sus formas (RF-02, HU-16)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  const vistos = {}
  for (const clima of CLIMAS) {
    await page.getByRole('radio', { name: new RegExp(clima) }).click()
    await expect(page.locator('.escena--inicio svg.mundo')).toHaveAttribute('data-clima', clima.toLowerCase())
    vistos[clima] = { formas: await formas(page), bordes: await bordesDelCielo(page) }
  }
  // Modo neutral: la tormenta se ve como cielo neutro, que también tiene que distinguirse de los demás
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('clima-interior:perfil'))
    localStorage.setItem('clima-interior:perfil', JSON.stringify({ ...p, preferencias: { ...p.preferencias, modoNeutral: true } }))
  })
  await page.reload()
  await page.getByRole('radio', { name: /Tormenta/ }).click()
  await expect(page.locator('.escena--inicio svg.mundo')).toHaveAttribute('data-clima', 'neutral')
  vistos.Neutral = { formas: await formas(page), bordes: await bordesDelCielo(page) }

  // 1. Atributos no cromáticos: ninguna combinación de formas se repite
  const firmas = Object.values(vistos).map((v) => JSON.stringify(v.formas))
  expect(new Set(firmas).size).toBe(firmas.length)
  // La densidad de nubes crece con el peso del día y la lluvia cambia de forma (HU-16: «densidad de nubes y forma de la lluvia»)
  const { Soleado: so, Nublado: nu, Lluvia: ll, Tormenta: to, Niebla: ni } = Object.fromEntries(Object.entries(vistos).map(([k, v]) => [k, v.formas]))
  expect(so.nubes).toBeLessThan(nu.nubes)
  expect(nu.nubes).toBeLessThan(ll.nubes)
  expect(ll.nubes).toBeLessThan(to.nubes)
  expect([ll.lluvia, to.lluvia]).toEqual(['vertical', 'diagonal'])
  expect([so.lluvia, nu.lluvia, ni.lluvia]).toEqual(['no', 'no', 'no'])
  expect(ni.niebla).toBe('true')

  // 2. Píxeles: en gris, cada par de climas difiere en sus bordes en al menos el 1 % del cielo
  const nombres = Object.keys(vistos)
  const pares = []
  for (let i = 0; i < nombres.length; i++) {
    for (let j = i + 1; j < nombres.length; j++) {
      const a = vistos[nombres[i]].bordes
      const b = vistos[nombres[j]].bordes
      const distintos = a.reduce((n, v, k) => n + (v !== b[k]), 0) / a.length
      pares.push({ par: `${nombres[i]} / ${nombres[j]}`, distintos: Math.round(distintos * 1000) / 10 })
    }
  }
  expect(pares.filter((p) => p.distintos < 1)).toEqual([])
})
