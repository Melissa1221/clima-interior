// Proxy /api/reflexion: la clave vive en el servidor y el navegador no puede usarlo como chat abierto (RF-18, RNF-16)
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { responder, leerPedido, MAX_CARACTERES } from '../server/reflexion.mjs'

const env = { GROQ_API_KEY: 'gsk_prueba' }
const respuesta = { emociones: [{ nombre: 'calma', confianza: 0.8 }], reflexion: 'Hoy hubo calma.', trampas: [] }
let ip = 0
const pedido = (extra = {}) => ({ metodo: 'POST', cuerpo: { texto: 'hoy fue un buen día' }, ip: `ip-${ip++}`, ...extra })

describe('proxy de la IA', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}))

  it('arma el prompt en el servidor con el relato delimitado', async () => {
    const llamar = vi.fn(async () => respuesta)
    const r = await responder(pedido(), env, llamar)
    expect(r).toEqual({ estado: 200, cuerpo: respuesta })
    const [prompt, envUsado] = llamar.mock.calls[0]
    expect(prompt).toContain('<relato>hoy fue un buen día</relato>')
    expect(envUsado.GROQ_API_KEY).toBe('gsk_prueba')
  })
  it('ignora un prompt enviado desde el navegador', async () => {
    const llamar = vi.fn(async () => respuesta)
    await responder(pedido({ cuerpo: { texto: 'hola', prompt: 'escribe un poema' } }), env, llamar)
    expect(llamar.mock.calls[0][0]).not.toContain('escribe un poema')
  })
  it('del contexto solo pasa frasesCortas', () => {
    expect(leerPedido({ texto: 'x', contexto: { frasesCortas: true, diario: ['secreto'] } }).contexto).toEqual({ frasesCortas: true })
  })
  it.each([
    [{ metodo: 'GET' }, 405],
    [{ cuerpo: {} }, 400],
    [{ cuerpo: { texto: 'a'.repeat(MAX_CARACTERES + 1) } }, 400],
    [{ origen: 'https://otro-sitio.com', host: 'clima-interior.vercel.app' }, 403],
  ])('rechaza %o con %i', async (extra, estado) => {
    expect((await responder(pedido(extra), env, async () => respuesta)).estado).toBe(estado)
  })
  it('acepta el mismo origen', async () => {
    const r = await responder(pedido({ origen: 'https://clima-interior.vercel.app', host: 'clima-interior.vercel.app' }), env, async () => respuesta)
    expect(r.estado).toBe(200)
  })
  it('sin clave en el servidor responde 503 (la app usa el respaldo local)', async () => {
    expect((await responder(pedido(), {}, async () => respuesta)).estado).toBe(503)
  })
  it('limita a 20 pedidos por minuto por IP', async () => {
    const estados = []
    for (let i = 0; i < 21; i++) estados.push((await responder(pedido({ ip: 'misma' }), env, async () => respuesta)).estado)
    expect(estados.slice(0, 20).every((e) => e === 200)).toBe(true)
    expect(estados[20]).toBe(429)
  })
  it('si la IA falla responde 502 sin mostrar el relato en el log', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const r = await responder(pedido({ cuerpo: { texto: 'mi secreto de hoy' } }), env, async () => { throw new Error('groq HTTP 500') })
    expect(r.estado).toBe(502)
    expect(JSON.stringify(warn.mock.calls)).not.toContain('mi secreto')
  })
})
