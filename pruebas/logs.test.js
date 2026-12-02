// RNF-12 · HU-23: cero datos sensibles en los logs. Un relato con un canario único pasa por cada camino que
// escribe en la consola (respuesta fuera del esquema, JSON roto, error del proveedor, filtro clínico, proxy)
// y el canario no puede aparecer en ningún console.*.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { proponerEmociones, fallaSinDatos } from '../src/llm/index.js'
import { responder } from '../server/reflexion.mjs'

const CANARIO = 'canario-7f3a9c'
const relato = `Hoy le conté a mi prima lo de ${CANARIO} y me sentí cansada`
const consola = {}

beforeEach(() => {
  for (const m of ['log', 'info', 'warn', 'error', 'debug']) consola[m] = vi.spyOn(console, m).mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())
const escrito = () => JSON.stringify(Object.values(consola).flatMap((s) => s.mock.calls))

// Un proveedor de prueba que se comporta como cada falla real
const proveedor = (proponer) => ({ nombre: 'prueba', enInternet: true, proponerEmociones: proponer })

describe('el relato no llega a la consola', () => {
  it('respuesta fuera del esquema que repite el relato', async () => {
    await proponerEmociones(relato, { proveedor: proveedor(async (t) => ({ eco: t, emociones: 'no es lista' })) })
    expect(consola.warn).toHaveBeenCalled()
    expect(escrito()).not.toContain(CANARIO)
  })

  it('JSON roto con el relato adentro (el mensaje de JSON.parse copia la respuesta)', async () => {
    // el modelo devolvió el relato tal cual, sin JSON: «Unexpected token 'c', "canario-…" is not valid JSON»
    await proponerEmociones(relato, { proveedor: proveedor(async () => JSON.parse(CANARIO)) })
    expect(consola.warn).toHaveBeenCalled()
    expect(escrito()).not.toContain(CANARIO)
  })

  it('error del proveedor con detalle que trae el relato', async () => {
    await proponerEmociones(relato, { proveedor: proveedor(async (t) => { throw new Error(`HTTP 400: el texto «${t}» no es válido`) }) })
    expect(escrito()).toContain('HTTP 400')
    expect(escrito()).not.toContain(CANARIO)
  })

  it('reflexión diagnóstica filtrada', async () => {
    const r = await proponerEmociones(relato, {
      proveedor: proveedor(async (t) => ({ emociones: [{ nombre: 'cansancio', confianza: 0.9 }], reflexion: `Tienes depresión por ${t}`, trampas: [] })),
    })
    expect(r.filtrada).toBe(true)
    expect(escrito()).not.toContain(CANARIO)
  })

  it('el proxy /api/reflexion con JSON roto del modelo', async () => {
    const r = await responder({ metodo: 'POST', cuerpo: { texto: relato }, ip: 'logs' }, { GROQ_API_KEY: 'gsk_prueba' },
      async () => JSON.parse(CANARIO))
    expect(r.estado).toBe(502)
    expect(consola.warn).toHaveBeenCalled()
    expect(escrito()).not.toContain(CANARIO)
  })
})

describe('fallaSinDatos', () => {
  it('deja pasar solo fallas conocidas, sin detalle', () => {
    expect(fallaSinDatos(new Error('HTTP 503: modelo ocupado con «algo»'))).toBe('HTTP 503')
    expect(fallaSinDatos(new Error('tiempo agotado'))).toBe('tiempo agotado')
    expect(fallaSinDatos(Object.assign(new Error('x'), { name: 'TimeoutError' }))).toBe('tiempo agotado')
    expect(fallaSinDatos(new SyntaxError(`Unexpected token in "${CANARIO}"`))).toBe('SyntaxError')
  })
})
