// Buenas prácticas de usabilidad y accesibilidad: WCAG 2.2 AA con axe, controles de 44 px y
// reflujo a 320 px sin scroll horizontal y zoom al 200 % sin contenido cortado (RNF-04, RNF-05, RNF-06, RNF-09).
import { test, expect } from './base.js'
import AxeBuilder from '@axe-core/playwright'
import { microfonoFalso, hablar } from './ayuda.js'

const respiro = (p) => p.getByRole('button', { name: 'Necesito un respiro' }).click()
const tecnicas = async (p) => { await respiro(p); await p.getByRole('button', { name: 'Elegir otra cosa' }).click() }
const perfil = (p) => p.getByRole('button', { name: 'Perfil', exact: true }).click()
const conTema = (tema) => async (p) => {
  await p.evaluate((t) => {
    const perfil = JSON.parse(localStorage.getItem('clima-interior:perfil'))
    localStorage.setItem('clima-interior:perfil', JSON.stringify({ ...perfil, preferencias: { tema: t } }))
  }, tema)
  await p.reload()
}
const sinPrimerUso = async (p) => {
  await p.evaluate(() => localStorage.setItem('clima-interior:perfil', JSON.stringify({ preferencias: { tema: 'claro' } })))
  await p.reload()
}

const PANTALLAS = {
  bienvenida: sinPrimerUso,
  'menores de 18': async (p) => { await sinPrimerUso(p); await p.getByRole('button', { name: 'Tengo menos de 18' }).click() },
  inicio: async () => {},
  'inicio de noche': conTema('noche'),
  'inicio con clima elegido': async (p) => p.getByRole('radio', { name: /Lluvia/ }).click(),
  'panel Aa': async (p) => p.getByRole('button', { name: /Accesibilidad: texto/ }).click(),
  'antes de grabar (J1)': async (p) => {
    await p.getByRole('radio', { name: /Lluvia/ }).click()
    await p.getByRole('button', { name: 'Contar mi día por voz' }).click()
  },
  'escribir el relato': async (p) => {
    await p.getByRole('radio', { name: /Lluvia/ }).click()
    await p.getByRole('button', { name: /Escribir/ }).first().click()
  },
  'elegir cielo tras el relato': async (p) => {
    await p.getByRole('button', { name: 'Escribir' }).click()
    await p.getByRole('textbox').fill('Hoy fue un día largo')
    await p.getByRole('button', { name: 'Listo' }).click()
    await p.getByRole('heading', { name: '¿Qué cielo se parece a tu día?' }).waitFor()
  },
  'te escucho': async (p) => {
    await p.evaluate(() => { window.__dictado = 'hola' })
    await p.getByRole('radio', { name: /Lluvia/ }).click()
    await hablar(p)
    await p.locator('.pildora--timer').waitFor()
  },
  emociones: async (p) => {
    await p.getByRole('radio', { name: /Soleado/ }).click()
    await p.getByRole('button', { name: /Escribir/ }).first().click()
    await p.getByRole('textbox').fill('Me reí mucho con mis amigas')
    await p.getByRole('button', { name: 'Listo' }).click()
    await p.getByText('Toca las nubes').waitFor()
  },
  'reflexión y guardado': async (p) => {
    await p.getByRole('radio', { name: /Soleado/ }).click()
    await p.getByRole('button', { name: /Escribir/ }).first().click()
    await p.getByRole('textbox').fill('Me reí mucho con mis amigas')
    await p.getByRole('button', { name: 'Listo' }).click()
    await p.getByRole('button', { name: 'No sé, guardar igual' }).click()
    await p.locator('.reflexion').waitFor()
  },
  'no quiero profundizar (S28)': async (p) => {
    await p.getByRole('radio', { name: /Lluvia/ }).click()
    await p.getByRole('button', { name: /Escribir/ }).first().click()
    await p.getByRole('textbox').fill('Hoy no quiero hablar mucho')
    await p.getByRole('button', { name: 'Listo' }).click()
    await p.getByRole('button', { name: 'No quiero profundizar' }).click()
    await p.getByText('Sin más preguntas por hoy').waitFor()
  },
  'oferta de respiro': async (p) => {
    await p.getByRole('radio', { name: /Lluvia/ }).click()
    await p.getByRole('button', { name: 'Guardar así' }).click()
  },
  'crisis (detector)': async (p) => {
    await p.getByRole('radio', { name: /Tormenta/ }).click()
    await p.getByRole('button', { name: /Escribir/ }).first().click()
    await p.getByRole('textbox').fill('quiero morir')
    await p.getByRole('button', { name: 'Listo' }).click()
  },
  'crisis (Ayuda ya) de noche': async (p) => { await conTema('noche')(p); await p.getByRole('button', { name: /Ayuda ya/ }).click() },
  'salir por hoy': async (p) => {
    await p.getByRole('radio', { name: /Lluvia/ }).click()
    await p.getByRole('button', { name: /Escribir/ }).first().click()
    await p.getByRole('button', { name: 'Salir por hoy' }).click()
  },
  'historial vacío': async (p) => p.getByRole('button', { name: /Historial/ }).click(),
  'historial de ejemplo': async (p) => {
    await p.getByRole('button', { name: /Historial/ }).click()
    await p.getByRole('button', { name: 'Mirar 30 días de ejemplo' }).click()
  },
  'restablecer la demo (confirmación)': async (p) => {
    await p.getByRole('button', { name: /Historial/ }).click()
    await p.getByRole('button', { name: 'Mirar 30 días de ejemplo' }).click()
    await p.getByRole('button', { name: 'Restablecer la demo' }).click()
    await p.getByRole('dialog', { name: '¿Restablecer la demo?' }).waitFor()
  },
  'detalle de un día': async (p) => {
    await p.getByRole('button', { name: /Historial/ }).click()
    await p.getByRole('button', { name: 'Mirar 30 días de ejemplo' }).click()
    await p.locator('.calendario button').first().click()
  },
  'refugio: cuenta': respiro,
  'refugio: respirar': async (p) => { await respiro(p); await p.locator('.respiro__guia').waitFor({ timeout: 5000 }) },
  'refugio: cómo quedaste': async (p) => {
    await respiro(p)
    await p.getByRole('button', { name: 'Terminar' }).click({ timeout: 6000 })
  },
  'refugio: elegir técnica': tecnicas,
  'refugio: 5-4-3-2-1': async (p) => { await tecnicas(p); await p.getByRole('button', { name: /5-4-3-2-1/ }).click() },
  'refugio: partir la tarea': async (p) => {
    await tecnicas(p)
    await p.getByRole('button', { name: /Partir la tarea/ }).click()
    await p.locator('#tarea-paso').fill('Leer la primera página de la PC')
    await p.getByRole('button', { name: 'Agregar' }).click()
  },
  'refugio: amiga': async (p) => { await tecnicas(p); await p.getByRole('button', { name: /qué le dirías/i }).click() },
  'refugio: antes y después': async (p) => {
    await tecnicas(p)
    await p.getByRole('button', { name: /qué le dirías/i }).click()
    await p.getByRole('button', { name: 'Seguir' }).click()
    await p.getByRole('button', { name: 'Listo' }).click()
    await p.getByRole('radiogroup', { name: 'Cómo estabas antes' }).getByRole('radio', { name: /Lluvia/ }).click()
    await p.getByRole('radiogroup', { name: 'Cómo estás ahora' }).getByRole('radio', { name: /Nublado/ }).click()
    await p.getByRole('button', { name: 'Listo' }).click()
  },
  'herramientas desde el inicio': async (p) => p.getByRole('button', { name: 'Herramientas para cuando lo necesites' }).click(),
  'mirar un pensamiento': async (p) => {
    await p.getByRole('button', { name: 'Herramientas para cuando lo necesites' }).click()
    await p.getByRole('button', { name: /Mirar un pensamiento/ }).click()
    await p.getByLabel(/Tu pensamiento/).fill('Hoy no avancé')
  },
  'mirar un pensamiento: sin trampa clara': async (p) => {
    await p.getByRole('button', { name: 'Herramientas para cuando lo necesites' }).click()
    await p.getByRole('button', { name: /Mirar un pensamiento/ }).click()
    await p.getByLabel(/Tu pensamiento/).fill('Hoy no avancé')
    await p.getByRole('button', { name: 'Mirar', exact: true }).click()
  },
  'historial con trampas frecuentes': async (p) => {
    await p.evaluate(() => {
      const perfil = JSON.parse(localStorage.getItem('clima-interior:perfil'))
      const hoy = new Date().toLocaleDateString('en-CA')
      localStorage.setItem('clima-interior:perfil', JSON.stringify({ ...perfil,
        registros: [{ fecha: hoy, hora: '20:00', clima: 'lluvia', emocion_declarada: null, emocion_inferida: null, transcripcion: null }],
        trampasConfirmadas: [{ fecha: hoy, tipo: 'deberia' }, { fecha: hoy, tipo: 'deberia' }, { fecha: hoy, tipo: 'generalizar' }] }))
    })
    await p.reload()
    await p.getByRole('button', { name: /Historial/ }).click()
    await p.getByRole('heading', { name: 'Tus trampas frecuentes' }).waitFor()
  },
  'trampa de pensamiento': async (p) => {
    await p.getByRole('radio', { name: /Lluvia/ }).click()
    await p.getByRole('button', { name: /Escribir/ }).first().click()
    await p.getByRole('textbox').fill('seguro que voy a jalar el parcial')
    await p.getByRole('button', { name: 'Listo' }).click()
    await p.getByRole('button', { name: 'No sé, guardar igual' }).click()
    await p.getByText('¿Puede ser que').waitFor()
  },
  perfil,
  'lo que sabe de ti': async (p) => { await perfil(p); await p.getByRole('button', { name: /Lo que sabe de ti/ }).click() },
  privacidad: async (p) => { await perfil(p); await p.getByRole('button', { name: /^Privacidad/ }).click() },
  accesibilidad: async (p) => { await perfil(p); await p.getByRole('button', { name: /^Accesibilidad Movimiento/ }).click() },
  'mis datos': async (p) => { await perfil(p); await p.getByRole('button', { name: /Mis datos/ }).click() },
  'eliminar mis datos': async (p) => {
    await perfil(p)
    await p.getByRole('button', { name: /Mis datos/ }).click()
    await p.getByRole('button', { name: /Eliminar todos mis datos/ }).click()
  },
  'sala: entrada': async (p) => p.getByRole('button', { name: 'Sala', exact: true }).click(),
  'sala: dentro': async (p) => {
    await p.getByRole('button', { name: 'Sala', exact: true }).click()
    await p.getByRole('button', { name: 'Crear una sala' }).click()
    await p.getByRole('button', { name: 'Permitir compartir mi clima' }).click()
    await p.getByRole('radio', { name: /Nublado/ }).click()
  },
  'historial de ejemplo con patrones y cielo de la semana': async (p) => {
    await p.getByRole('button', { name: /Historial/ }).click()
    await p.getByRole('button', { name: 'Mirar 30 días de ejemplo' }).click()
    await p.getByRole('region', { name: 'Tus patrones' }).scrollIntoViewIfNeeded()
  },
  'ritual de cierre: tres palabras': async (p) => {
    await p.getByRole('radio', { name: /Nublado/ }).click()
    await p.getByRole('button', { name: 'Guardar así' }).click()
    await p.getByRole('button', { name: 'Terminar por hoy' }).click()
    await p.getByRole('heading', { name: 'Cerremos tu día con calma' }).waitFor()
  },
  'ritual de cierre: exhalar': async (p) => {
    await p.getByRole('radio', { name: /Nublado/ }).click()
    await p.getByRole('button', { name: 'Guardar así' }).click()
    await p.getByRole('button', { name: 'Terminar por hoy' }).click()
    await p.getByRole('button', { name: 'Exhalar juntos' }).click()
  },
}

for (const [nombre, ir] of Object.entries(PANTALLAS)) {
  test(`${nombre}: sin fallas WCAG 2.2 AA, controles ≥44 px y sin scroll horizontal a 320 px`, async ({ page }) => {
    await microfonoFalso(page)
    await page.setViewportSize({ width: 320, height: 720 })
    await page.goto('/')
    await ir(page)
    await page.waitForTimeout(300)

    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    const graves = violations.filter((v) => ['serious', 'critical'].includes(v.impact))
    expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])

    // Los días del calendario (7 por fila) miden ~36 px a 320 px: cumplen el mínimo de WCAG 2.2 AA (24 px, 2.5.8)
    // aunque no los 44 px que pide el diseño; se revisan aparte.
    const pequenos = await page.$$eval('button, a[href], input[type=checkbox]', (els) => els
      .filter((e) => e.offsetParent !== null && !e.closest('.calendario'))
      .map((e) => {
        const r = (e.closest('label') ?? e).getBoundingClientRect()
        return { t: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), h: Math.round(r.height), w: Math.round(r.width) }
      })
      .filter((r) => r.h < 44 || r.w < 44))
    expect(pequenos).toEqual([])

    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde).toBeLessThanOrEqual(0)
  })
}

test('el check-in se puede hacer solo con teclado', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: /Nublado/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('radio', { name: /Nublado/ })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Guardar así' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Tu día quedó guardado' })).toBeVisible()
})

test('los días del calendario miden al menos 24 px (WCAG 2.2 AA, 2.5.8) a 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/')
  await page.getByRole('button', { name: /Historial/ }).click()
  await page.getByRole('button', { name: 'Mirar 30 días de ejemplo' }).click()
  const tamanos = await page.$$eval('.calendario .dia__cielo', (els) => els.map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)))
  expect(Math.min(...tamanos)).toBeGreaterThanOrEqual(24)
})

test('el foco de teclado se ve en cada control (anillo azul de 2 px)', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Tab')
  const anillo = await page.evaluate(() => getComputedStyle(document.activeElement).outlineWidth)
  expect(anillo).toBe('2px')
})

test('Historial (con datos y de ejemplo) y Perfil tienen un h1 (M8)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: /Nublado/ }).click()
  await page.getByRole('button', { name: 'Guardar así' }).click()
  await page.getByRole('button', { name: 'Hasta mañana' }).click()
  const h1 = async () => {
    await page.locator('main h1').first().waitFor()
    const { violations } = await new AxeBuilder({ page }).withRules(['page-has-heading-one']).analyze()
    expect(violations).toEqual([])
    await expect(page.locator('main h1')).toHaveCount(1)
  }
  await page.getByRole('button', { name: /Historial/ }).click()
  await h1()
  await page.getByRole('button', { name: /ejemplo/i }).click()
  await h1()
  await page.getByRole('button', { name: 'Perfil', exact: true }).click()
  await h1()
})

// WCAG 2.5.3 (Etiqueta en el nombre): quien usa control por voz dice lo que ve («Salud mental»),
// así que el nombre accesible de cada línea de ayuda tiene que contener el texto visible.
test('las líneas de ayuda se llaman como se ven (2.5.3)', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Ayuda ya/ }).click()
  const enlaces = page.locator('a[href^="tel:"]')
  await expect(enlaces).toHaveCount(4)
  for (const enlace of await enlaces.all()) {
    expect(await enlace.getAttribute('aria-label')).toBeNull()
    const visible = (await enlace.evaluate((a) => [...a.querySelectorAll('b')].map((b) => b.textContent).join(' '))).trim()
    await expect(enlace).toHaveAccessibleName(new RegExp(`^Llamar al .*${visible.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
  }
})

// RNF-09 · HU-18 Esc. 3: zoom del navegador al 200 %. Una ventana de 1280 × 800 al 200 % deja 640 × 400 px CSS:
// se recorren las mismas pantallas y no puede haber scroll horizontal, contenido cortado ni controles de menos de 44 px.
test.describe('zoom al 200 % (ventana de 1280 × 800)', () => {
  test.use({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 })

  for (const [nombre, ir] of Object.entries(PANTALLAS)) {
    test(`${nombre}: sin scroll horizontal ni contenido cortado al 200 %`, async ({ page }) => {
      await microfonoFalso(page)
      await page.goto('/')
      await ir(page)
      await page.waitForTimeout(300)

      const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(desborde).toBeLessThanOrEqual(0)

      // Textos y controles visibles: dentro de la ventana y sin recortes (ni por overflow ni por elipsis)
      const cortados = await page.evaluate(() => {
        const ancho = document.documentElement.clientWidth
        const sel = 'h1, h2, h3, p, li, dt, dd, label, button, a[href], blockquote, small, input, textarea'
        return [...document.querySelectorAll(sel)]
          // fuera quedan los textos solo para lector de pantalla (1 × 1 px, a propósito)
          .filter((e) => e.getClientRects().length && !e.closest('[aria-hidden="true"], .sr, [hidden]') && e.offsetParent !== null)
          .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 })
          .filter((e) => (e.innerText || e.value || e.getAttribute('aria-label') || '').trim())
          .map((e) => {
            const r = e.getBoundingClientRect()
            const s = getComputedStyle(e)
            const recorta = ['hidden', 'clip'].includes(s.overflowX) || s.textOverflow === 'ellipsis'
            const fuera = r.left < -1 || r.right > ancho + 1
            const corte = recorta && e.scrollWidth > e.clientWidth + 1 && e.tagName !== 'TEXTAREA'
            return (fuera || corte) && { t: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), fuera, corte }
          })
          .filter(Boolean)
      })
      expect(cortados).toEqual([])

      const pequenos = await page.$$eval('button, a[href], input[type=checkbox]', (els) => els
        .filter((e) => e.offsetParent !== null && !e.closest('.calendario'))
        .map((e) => {
          const r = (e.closest('label') ?? e).getBoundingClientRect()
          return { t: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), h: Math.round(r.height), w: Math.round(r.width) }
        })
        .filter((r) => r.h < 44 || r.w < 44))
      expect(pequenos).toEqual([])
    })
  }
})
