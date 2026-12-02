// Voz natural por /api/voz: solo con permiso de IA en internet, con respaldo a la voz del navegador (RF-09, RF-18)
import { describe, it, expect, vi } from 'vitest'
import { responderVoz, MAX_CARACTERES_VOZ } from '../server/voz.mjs'
import { crearTtsNube, vozNubePermitida } from '../src/voz/tts-nube.js'

const env = { ELEVENLABS_API_KEY: 'k' }
let ip = 0
const pedido = (extra = {}) => ({ metodo: 'POST', cuerpo: { texto: 'Al final todo resultó bacán.' }, ip: `v-${ip++}`, ...extra })

describe('proxy de voz', () => {
  it('devuelve audio', async () => {
    const r = await responderVoz(pedido(), env, async () => Buffer.from('mp3'))
    expect(r).toMatchObject({ estado: 200, tipo: 'audio/mpeg' })
  })
  it.each([
    [{ metodo: 'GET' }, 405],
    [{ cuerpo: { texto: '' } }, 400],
    [{ cuerpo: { texto: 'a'.repeat(MAX_CARACTERES_VOZ + 1) } }, 400],
    [{ origen: 'https://otro.com', host: 'clima-interior.vercel.app' }, 403],
  ])('rechaza %o con %i', async (extra, estado) => {
    expect((await responderVoz(pedido(extra), env, async () => Buffer.from('x'))).estado).toBe(estado)
  })
  it('sin clave responde 503', async () => {
    expect((await responderVoz(pedido(), {}, async () => Buffer.from('x'))).estado).toBe(503)
  })
  it('si falla no muestra el texto en el log', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const r = await responderVoz(pedido({ cuerpo: { texto: 'mi secreto' } }), env, async () => { throw new Error('elevenlabs HTTP 401') })
    expect(r.estado).toBe(502)
    expect(JSON.stringify(warn.mock.calls)).not.toContain('mi secreto')
  })
})

describe('proveedor de voz en la nube', () => {
  const web = () => ({ disponible: () => true, callar: vi.fn(), decir: vi.fn((t, o) => { o?.alTerminar?.(); return { cancelar() {} } }) })
  it('sin permiso de IA en internet usa la voz del navegador y no llama al servidor', () => {
    const w = web(); const pedir = vi.fn()
    crearTtsNube({ web: w, permitida: () => false, pedir }).decir('hola')
    expect(pedir).not.toHaveBeenCalled()
    expect(w.decir).toHaveBeenCalled()
  })
  it('si el servidor falla, lee con la voz del navegador', async () => {
    const w = web(); const alTerminar = vi.fn()
    crearTtsNube({ web: w, permitida: () => true, pedir: async () => ({ ok: false, status: 503 }) }).decir('hola', { alTerminar })
    await vi.waitFor(() => expect(w.decir).toHaveBeenCalled())
    expect(alTerminar).toHaveBeenCalledTimes(1)
  })
  it('el permiso sale del perfil guardado', () => {
    const almacen = (p) => ({ getItem: () => JSON.stringify(p) })
    expect(vozNubePermitida(almacen({ privacidad: { iaEnInternet: true } }))).toBe(true)
    expect(vozNubePermitida(almacen({ privacidad: { iaEnInternet: false } }))).toBe(false)
    expect(vozNubePermitida({ getItem: () => null })).toBe(false)
  })
})
