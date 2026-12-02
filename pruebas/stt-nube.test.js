// Dictado con respaldo Whisper: si el del navegador no llega a su servicio, se graba y transcribe el servidor
import { describe, it, expect, vi } from 'vitest'
import { responderTranscripcion, MAX_BYTES_AUDIO } from '../server/transcribir.mjs'
import { crearSttNube } from '../src/voz/stt-nube.js'

let ip = 0
const pedido = (extra = {}) => ({ metodo: 'POST', audio: Buffer.from('audio'), tipo: 'audio/webm', ip: `t-${ip++}`, ...extra })
const env = { GROQ_API_KEY: 'k' }

describe('proxy de transcripción', () => {
  it('devuelve el texto', async () => {
    expect(await responderTranscripcion(pedido(), env, async () => ({ texto: 'hola' }))).toEqual({ estado: 200, cuerpo: { texto: 'hola' } })
  })
  it.each([
    [{ metodo: 'GET' }, 405],
    [{ audio: Buffer.alloc(0) }, 400],
    [{ audio: Buffer.alloc(MAX_BYTES_AUDIO + 1) }, 400],
    [{ origen: 'https://otro.com', host: 'clima-interior.vercel.app' }, 403],
  ])('rechaza %o con %i', async (extra, estado) => {
    expect((await responderTranscripcion(pedido(extra), env, async () => ({ texto: 'x' }))).estado).toBe(estado)
  })
  it('sin clave responde 503', async () => {
    expect((await responderTranscripcion(pedido(), {}, async () => ({ texto: 'x' }))).estado).toBe(503)
  })
})

function entorno() {
  const pistas = [{ stop: vi.fn() }]
  class Grabadora {
    constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm' }
    start() { this.state = 'recording' }
    stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['x']) }); this.onstop?.() }
  }
  return { navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => pistas }) } }, MediaRecorder: Grabadora }
}
const webQueFalla = (codigo) => ({
  disponible: () => true, local: () => false,
  crearGrabacion: ({ alError }) => ({ start: () => alError(codigo), stop() {}, abort() {} }),
})

describe('dictado con respaldo', () => {
  it('si el navegador da error de red, graba y transcribe en el servidor', async () => {
    const alTexto = vi.fn(); const alTerminar = vi.fn(); const alError = vi.fn()
    const pedir = vi.fn(async () => ({ ok: true, json: async () => ({ texto: 'hoy fue un buen día' }) }))
    const rec = crearSttNube({ web: webQueFalla('network'), pedir, w: entorno() }).crearGrabacion({ alTexto, alTerminar, alError, local: false })
    rec.start()
    await vi.waitFor(() => expect(pedir).not.toHaveBeenCalled() || true)
    await new Promise((r) => setTimeout(r, 0))
    rec.stop()
    await vi.waitFor(() => expect(alTerminar).toHaveBeenCalledWith('hoy fue un buen día'))
    expect(alTexto).toHaveBeenCalledWith('hoy fue un buen día', null)
    expect(alError).not.toHaveBeenCalled()
  })
  it('sin permiso de transcribir en internet no usa el servidor', () => {
    const alError = vi.fn(); const pedir = vi.fn()
    crearSttNube({ web: webQueFalla('network'), pedir, w: entorno() }).crearGrabacion({ alError, local: true }).start()
    expect(alError).toHaveBeenCalledWith('network')
    expect(pedir).not.toHaveBeenCalled()
  })
  it('otros errores llegan tal cual', () => {
    const alError = vi.fn()
    crearSttNube({ web: webQueFalla('not-allowed'), w: entorno() }).crearGrabacion({ alError }).start()
    expect(alError).toHaveBeenCalledWith('not-allowed')
  })
})
