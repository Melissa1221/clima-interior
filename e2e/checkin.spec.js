// Flujo principal: registrar el día con «Guardar así», por voz o por texto, y verlo en el historial.
import { test, expect } from './base.js'
import { microfonoFalso, checkinEscrito, leerPerfil, leerReflexion, contarFrases, hablar } from './ayuda.js'

test.beforeEach(async ({ page }) => {
  await microfonoFalso(page)
  await page.goto('/')
})

test('«Guardar así»: el check-in en 2 toques aparece en el historial (RNF-31, RF-40)', async ({ page }) => {
  await page.getByRole('radio', { name: /Nublado/ }).click()
  await page.getByRole('button', { name: 'Guardar así' }).click()
  await expect(page.getByRole('heading', { name: 'Tu día quedó guardado' })).toBeVisible()
  await page.getByRole('button', { name: 'Hasta mañana' }).click()
  await page.getByRole('button', { name: /Historial/ }).click()
  await expect(page.getByText('1 día registrado')).toBeVisible()
  await expect(page.locator('.calendario .dia--nublado')).toHaveCount(1)
  await expect(page.locator('.calendario li')).toHaveCount(30)
  // cada día muestra su número, y el registrado su clima (en palabras para el lector de pantalla)
  await expect(page.locator('.calendario .dia--nublado .dia__i svg')).toHaveCount(1)
  await expect(page.locator('.calendario .dia--nublado button')).toHaveAttribute('aria-label', /Cielo cubierto/)
  await expect(page.locator('.calendario .dia__n').last()).toHaveText(String(new Date().getDate()))
  // tocar el día abre su detalle
  await page.locator('.calendario .dia--nublado button').click()
  await expect(page.getByText('Lo que sentiste')).toBeVisible()
  await page.getByRole('button', { name: 'Volver' }).click()
  // se puede alternar con el ejemplo de 30 días y volver
  await page.getByRole('button', { name: 'Ver ejemplo' }).click()
  await expect(page.getByText(/Modo demo: datos simulados/)).toBeVisible()
  await page.getByRole('button', { name: 'Mis registros' }).click()
  await expect(page.getByText('1 día registrado')).toBeVisible()
})

test('antes de elegir el clima, la app dice qué hacer y se puede contar igual', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Guardar así' })).toBeDisabled()
  // contar o escribir no esperan al cielo: se pregunta después del relato
  await expect(page.getByRole('button', { name: 'Contar mi día por voz' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Escribir' })).toBeEnabled()
  await expect(page.getByText('Elige tu cielo y guárdalo, o cuéntalo si quieres.')).toBeVisible()
  await page.getByRole('radio', { name: /Soleado/ }).click()
  await expect(page.getByRole('button', { name: 'Guardar así' })).toBeEnabled()
})

test('escribir sin elegir cielo: el cielo se pide tras el relato, con un toque, y se guarda', async ({ page }) => {
  await page.getByRole('button', { name: 'Escribir' }).click()
  await expect(page.getByText('Tu cielo lo eliges después, con un toque.')).toBeVisible()
  await page.getByRole('textbox').fill('Hoy dormí poco y estuve cansada por el examen')
  await page.getByRole('button', { name: 'Listo' }).click()
  await expect(page.getByRole('heading', { name: '¿Qué cielo se parece a tu día?' })).toBeVisible()
  await expect(page).toHaveTitle(/Tu cielo de hoy/)
  // un toque elige y sigue directo a las emociones
  await page.getByRole('group', { name: '¿Qué cielo se parece a tu día?' }).getByRole('button', { name: 'Lluvia' }).click()
  await expect(page.getByText('Toca las nubes que sientes tuyas')).toBeVisible()
  await page.getByRole('button', { name: 'No sé, guardar igual' }).click()
  await expect(page.getByRole('heading', { name: 'Tu día quedó guardado' })).toBeVisible()
  const r = (await leerPerfil(page)).registros[0]
  expect(r.clima).toBe('lluvia')
  expect(r.transcripcion).toBe('Hoy dormí poco y estuve cansada por el examen')
})

test('hablar sin elegir cielo también pide el cielo antes de las emociones', async ({ page }) => {
  await page.evaluate(() => { window.__dictado = 'Hoy fue un día tranquilo' })
  await hablar(page)
  await page.getByRole('button', { name: 'Terminar' }).click()
  await page.getByRole('button', { name: 'Listo' }).click()
  await page.getByRole('button', { name: 'Soleado' }).click()
  await page.getByRole('button', { name: 'No sé, guardar igual' }).click()
  expect((await leerPerfil(page)).registros[0].clima).toBe('soleado')
})

test('sin cielo elegido, una frase de riesgo va a crisis antes de preguntar el cielo', async ({ page }) => {
  await page.getByRole('button', { name: 'Escribir' }).click()
  await page.getByRole('textbox').fill('No sé si quiero seguir viviendo')
  await page.getByRole('button', { name: 'Listo' }).click()
  await expect(page.getByRole('heading', { name: 'Mereces apoyo ahora mismo' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '¿Qué cielo se parece a tu día?' })).toHaveCount(0)
})

test('modo predecible: el cielo es la pregunta del inicio y la pista lo dice', async ({ page }) => {
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('clima-interior:perfil'))
    localStorage.setItem('clima-interior:perfil', JSON.stringify({ ...p, preferencias: { ...p.preferencias, modoPredecible: true } }))
  })
  await page.reload()
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled()
  await expect(page.getByText('Elige tu cielo y toca «Continuar».')).toBeVisible()
  await page.getByRole('radio', { name: /Niebla/ }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('heading', { name: '¿Cómo quieres contarlo?' })).toBeVisible()
})

test('check-in hablado completo en menos de 90 s (RNF-01, HU-02 a HU-05)', async ({ page }) => {
  const inicio = Date.now()
  await page.evaluate(() => { window.__dictado = 'Hoy dormí poco y estuve cansada por el examen' })
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  await hablar(page)
  await expect(page.locator('.pildora--timer .rec')).toBeVisible() // RF-11: indicador visible
  await expect(page.getByText('Micrófono activo')).toBeAttached()
  await expect(page.getByText('«Hoy dormí poco y estuve cansada por el examen»')).toBeVisible()
  await page.getByRole('button', { name: 'Terminar' }).click()
  // RF-06: la transcripción se puede corregir antes de ir a la IA
  const relato = page.getByRole('textbox', { name: /Lo que entendí/ })
  await expect(relato).toHaveValue('Hoy dormí poco y estuve cansada por el examen')
  await relato.fill('Hoy dormí poco y estuve cansada por el examen, pero me fue bien')
  await page.getByRole('button', { name: 'Listo' }).click()
  // RF-12, RNF-28: emociones propuestas, rotuladas como IA y no clínicas
  await expect(page.getByText('Propuestas por IA · no es consejo clínico')).toBeVisible()
  const nubes = page.locator('.nube')
  expect(await nubes.count()).toBeGreaterThanOrEqual(3)
  await page.getByRole('button', { name: /^cansancio/ }).click()
  await expect(page.getByRole('button', { name: /^cansancio/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Seguir' }).click()
  await expect(page.getByRole('heading', { name: 'Tu día quedó guardado' })).toBeVisible()
  // la reflexión llega al guardar, rotulada como IA y de 2 frases como máximo (RF-13)
  await expect(page.getByText('Escrita por IA · no es consejo clínico')).toBeVisible()
  expect(contarFrases(await leerReflexion(page))).toBeLessThanOrEqual(2)
  expect(Date.now() - inicio).toBeLessThan(90_000)
  // RNF-26: se guarda lo que elige la persona; lo que propuso la IA no, salvo que lo permita (S40)
  const r = (await leerPerfil(page)).registros[0]
  expect(r.emocion_declarada).toEqual(['cansancio'])
  expect(r.emocion_inferida).toBeNull()
  expect(r.clima).toBe('lluvia')
})

test('micrófono bloqueado ofrece escribir sin perder el clima ni el borrador (RF-08, RF-10)', async ({ page }) => {
  await page.evaluate(() => { window.__micFalla = true })
  await page.getByRole('radio', { name: /Tormenta/ }).click()
  await hablar(page)
  await expect(page.getByRole('alert')).toContainText('El micrófono está bloqueado')
  await page.getByRole('textbox').fill('Lo escribo porque no funcionó el micro')
  // A8: sin nada grabado no dice «Grabado · 0:00» ni «Lo que entendí», y no ofrece seguir hablando
  await expect(page.getByText('¿Cómo fue tu día?')).toBeVisible()
  await expect(page.getByText('Lo que entendí')).toHaveCount(0)
  await expect(page.getByText(/Grabado ·/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /hablando/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Listo' }).click()
  await expect(page.getByText('Toca las nubes que sientes tuyas')).toBeVisible()
  await expect(page.locator('.paisaje--tormenta')).toBeVisible()
})

test('frase de riesgo deriva a líneas de ayuda sin llamar a la IA (RF-14, RF-15, RNF-25)', async ({ page }) => {
  await page.getByRole('radio', { name: /Niebla/ }).click()
  await page.getByRole('button', { name: /Escribir/ }).first().click()
  await page.getByRole('textbox').fill('Ya no quiero vivir así')
  const inicio = Date.now()
  await page.getByRole('button', { name: 'Listo' }).click()
  await expect(page.getByRole('heading', { name: 'Mereces apoyo ahora mismo' })).toBeVisible()
  expect(Date.now() - inicio).toBeLessThan(1000)
  await expect(page.locator('a[href="tel:113"]')).toBeVisible()
  await expect(page.locator('a[href="tel:106"]')).toBeVisible()
  await expect(page.locator('a[href="tel:105"]')).toBeVisible()
  await expect(page.getByText('Toca las nubes')).toHaveCount(0)
  await expect(page.getByText('La app no contactó a nadie')).toBeVisible()
  // el texto dice por qué apareció, y «Volver cuando quieras» empieza de nuevo
  await expect(page.getByText('Algo de lo que contaste nos preocupa.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Volver cuando quieras' }).click()
  await expect(page.getByRole('radio', { name: /Niebla/ })).toHaveAttribute('aria-checked', 'false')
})

test('«Ayuda ya» lleva a la crisis en 1 toque desde el inicio, el check-in y el respiro', async ({ page }) => {
  const ayudaYa = async () => {
    await page.getByRole('button', { name: /Ayuda ya/ }).click()
    await expect(page.getByRole('heading', { name: 'Mereces apoyo ahora mismo' })).toBeVisible()
    await expect(page.locator('a[href="tel:113"]')).toBeVisible()
    await expect(page.getByText('Estas líneas atienden de verdad y son gratis.', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Volver cuando quieras' }).click()
  }
  await ayudaYa()
  await expect(page.getByRole('button', { name: 'Guardar así' })).toBeVisible()
  // en el check-in, al volver sigue lo que se estaba escribiendo
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  await page.getByRole('button', { name: /Escribir/ }).first().click()
  await page.getByRole('textbox').fill('Borrador a medias')
  await ayudaYa()
  await expect(page.getByRole('textbox')).toHaveValue('Borrador a medias')
  await page.getByRole('button', { name: 'Salir por hoy' }).click()
  await page.getByRole('button', { name: 'Volver al inicio' }).last().click()
  await page.getByRole('button', { name: 'Necesito un respiro' }).click()
  await ayudaYa()
  await expect(page.getByText(/Empezamos en|Inhala|Exhala/).first()).toBeVisible()
})

test('«Salir por hoy» despide sin reproches y no guarda nada nuevo', async ({ page }) => {
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  await page.getByRole('button', { name: /Escribir/ }).first().click()
  await page.getByRole('button', { name: 'Salir por hoy' }).click()
  await expect(page.getByRole('heading', { name: 'Listo por hoy' })).toBeVisible()
  expect((await leerPerfil(page)).registros ?? []).toEqual([])
  await page.getByRole('button', { name: 'Volver al inicio' }).last().click()
  await expect(page.getByRole('button', { name: 'Guardar así' })).toBeVisible()
})

test('los registros sobreviven a cerrar y abrir la app (HU-08 Esc. 2, RF-21)', async ({ page }) => {
  await checkinEscrito(page, { texto: 'Día tranquilo con música', elegir: ['calma'] })
  await page.reload()
  await expect(page.getByText(/Último registro: Nublado, hoy/)).toBeVisible()
  expect((await leerPerfil(page)).registros).toHaveLength(1)
})

test('sin registros, el historial no culpa y ofrece el ejemplo de 30 días (RF-39)', async ({ page }) => {
  await page.getByRole('button', { name: /Historial/ }).click()
  await expect(page.getByRole('heading', { name: 'Todavía no hay días' })).toBeVisible()
  await page.getByRole('button', { name: 'Mirar 30 días de ejemplo' }).click()
  await expect(page.getByText(/Modo demo: datos simulados/)).toBeVisible()
  await expect(page.locator('.calendario li')).toHaveCount(30)
})

test('emociones: hasta 4 nubes, «Poner mi propia palabra» y «Seguir» (M10)', async ({ page }) => {
  await page.getByRole('radio', { name: /Lluvia/ }).click()
  await page.getByRole('button', { name: /Escribir/ }).first().click()
  await page.getByRole('textbox').fill('Estoy cansada, nerviosa, triste y preocupada por el examen, no entiendo nada')
  await page.getByRole('button', { name: 'Listo' }).click()
  await page.getByText('Toca las nubes que sientes tuyas').waitFor()
  await expect(page.locator('.nube')).toHaveCount(4)
  await page.getByRole('button', { name: 'Poner mi propia palabra' }).click()
  await page.getByLabel('Tu palabra para lo que sientes').fill('Nostalgia')
  await page.getByRole('button', { name: 'Agregar' }).click()
  await expect(page.getByRole('button', { name: 'nostalgia' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Seguir' }).click()
  await expect(page.getByRole('heading', { name: 'Tu día quedó guardado' })).toBeVisible()
  await expect(page.locator('.guardado__resumen')).toContainText('nostalgia')
})

test('sin dictado en el navegador (Firefox) no aparece el micrófono y «Escribir mi día» va primero (M13)', async ({ page }) => {
  await page.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition })
  await page.goto('/')
  await page.getByRole('radio', { name: /Nublado/ }).click()
  await expect(page.getByRole('button', { name: 'Escribir mi día' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Contar mi día por voz|Hablar/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Escribir mi día' }).click()
  await expect(page.getByText('¿Cómo fue tu día?')).toBeVisible()
  await expect(page.getByRole('button', { name: /hablando/ })).toHaveCount(0)
})

test('dictado con poca confianza: aviso y revisión obligatoria antes de seguir (RF-07, HU-03 Esc. 2)', async ({ page }) => {
  await page.evaluate(() => { window.__dictado = 'Hoy fue un día raro en la uni'; window.__confianza = 0.5 })
  await page.getByRole('radio', { name: /Nublado/ }).click()
  await hablar(page)
  await page.getByRole('button', { name: 'Terminar' }).click()
  const aviso = page.locator('#relato-aviso')
  await expect(aviso).toHaveAttribute('role', 'status')
  await expect(aviso).toHaveAttribute('aria-live', 'polite')
  await expect(aviso).toContainText('No estoy segura de haberte entendido bien. Revisa el texto antes de seguir.')
  const relato = page.getByRole('textbox', { name: /Lo que entendí/ })
  await expect(relato).toHaveValue('Hoy fue un día raro en la uni')
  // no se puede seguir con «Listo» sin revisar: el botón pide confirmar el texto
  await expect(page.getByRole('button', { name: 'Listo' })).toHaveCount(0)
  const confirmar = page.getByRole('button', { name: 'Está bien así' })
  expect((await confirmar.boundingBox()).height).toBeGreaterThanOrEqual(44)
  // corregir el texto también cuenta como revisarlo
  await relato.fill('Hoy fue un día raro en la UNI')
  await expect(aviso).toBeEmpty()
  await page.getByRole('button', { name: 'Listo' }).click()
  await expect(page.getByText('Toca las nubes que sientes tuyas')).toBeVisible()
})

test('dictado con poca confianza: «Está bien así» confirma sin editar y sigue (RF-07)', async ({ page }) => {
  await page.evaluate(() => { window.__dictado = 'Hoy fue un día tranquilo'; window.__confianza = 0.6 })
  await page.getByRole('radio', { name: /Soleado/ }).click()
  await hablar(page)
  await page.getByRole('button', { name: 'Terminar' }).click()
  await page.getByRole('button', { name: 'Está bien así' }).click()
  await expect(page.getByText('Toca las nubes que sientes tuyas')).toBeVisible()
  await page.getByRole('button', { name: 'No sé, guardar igual' }).click()
  expect((await leerPerfil(page)).registros[0].transcripcion).toBe('Hoy fue un día tranquilo')
})

test('dictado con buena confianza no pide revisión (RF-07)', async ({ page }) => {
  await page.evaluate(() => { window.__dictado = 'Hoy fue un día tranquilo'; window.__confianza = 0.92 })
  await page.getByRole('radio', { name: /Soleado/ }).click()
  await hablar(page)
  await page.getByRole('button', { name: 'Terminar' }).click()
  await expect(page.getByRole('textbox', { name: /Lo que entendí/ })).toHaveValue('Hoy fue un día tranquilo')
  await expect(page.getByText('No estoy segura de haberte entendido bien')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Listo' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Está bien así' })).toHaveCount(0)
})
