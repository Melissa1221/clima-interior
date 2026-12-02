// RF-31 · HU-01 Esc. 2: el volumen de la voz mueve el paisaje; al callar, vuelve despacio
import { describe, it, expect, vi } from 'vitest'
import { escucharVolumen, nivelRMS, suavizar } from '../src/voz/volumen.js'

const onda = (amplitud, n = 512) => Uint8Array.from({ length: n }, (_, i) => 128 + Math.round(amplitud * 127 * Math.sin(i / 4)))

describe('nivelRMS', () => {
  it('el silencio y el ruido de fondo valen 0', () => {
    expect(nivelRMS(new Uint8Array(512).fill(128))).toBe(0)
    expect(nivelRMS(onda(0.01))).toBe(0)
    expect(nivelRMS(new Uint8Array())).toBe(0)
  })
  it('más fuerte, más nivel, sin pasar de 1', () => {
    const bajo = nivelRMS(onda(0.05))
    const medio = nivelRMS(onda(0.15))
    expect(bajo).toBeGreaterThan(0)
    expect(medio).toBeGreaterThan(bajo)
    expect(nivelRMS(onda(1))).toBe(1)
  })
})

describe('suavizar', () => {
  it('sube rápido al hablar y baja despacio al callar', () => {
    let n = 0
    for (let i = 0; i < 5; i++) n = suavizar(n, 1)
    expect(n).toBeGreaterThan(0.8) // 5 cuadros (~80 ms) bastan para reaccionar
    let cuadros = 0
    while (n > 0.1) { n = suavizar(n, 0); cuadros++ }
    expect(cuadros).toBeGreaterThan(40) // más de medio segundo en volver: la niebla regresa lentamente
  })
  it('llega a 0 exacto en silencio', () => {
    let n = 0.5
    for (let i = 0; i < 500; i++) n = suavizar(n, 0)
    expect(n).toBe(0)
  })
})

describe('escucharVolumen', () => {
  function ventanaFalsa({ falla = false, amplitud = 0.2 } = {}) {
    const pista = { stop: vi.fn() }
    const cuadros = []
    const ctx = {
      state: 'running',
      close: vi.fn(() => Promise.resolve()),
      createAnalyser: () => ({ fftSize: 0, getByteTimeDomainData: (m) => m.set(onda(amplitud, m.length)) }),
      createMediaStreamSource: () => ({ connect: vi.fn() }),
    }
    return {
      pista, ctx, cuadros,
      w: {
        AudioContext: function () { return ctx },
        navigator: { mediaDevices: { getUserMedia: vi.fn(async () => { if (falla) throw new Error('NotAllowedError'); return { getTracks: () => [pista] } }) } },
        requestAnimationFrame: (fn) => cuadros.push(fn),
        cancelAnimationFrame: vi.fn(),
      },
    }
  }
  it('mide el micrófono en cada cuadro y al cerrar suelta el micrófono y el audio', async () => {
    const { w, pista, ctx, cuadros } = ventanaFalsa()
    const niveles = []
    const cerrar = await escucharVolumen({ alNivel: (n) => niveles.push(n), w })
    for (let i = 0; i < 4; i++) cuadros[i]()
    expect(niveles.length).toBe(5)
    expect(niveles.at(-1)).toBeGreaterThan(niveles[0])
    cerrar()
    expect(pista.stop).toHaveBeenCalled()
    expect(ctx.close).toHaveBeenCalled()
  })
  it('sin permiso del micrófono no rompe nada', async () => {
    const { w } = ventanaFalsa({ falla: true })
    const alNivel = vi.fn()
    const cerrar = await escucharVolumen({ alNivel, w })
    expect(alNivel).not.toHaveBeenCalled()
    expect(() => cerrar()).not.toThrow()
  })
  it('sin Web Audio no hace nada', async () => {
    const cerrar = await escucharVolumen({ alNivel: vi.fn(), w: { navigator: {} } })
    expect(typeof cerrar).toBe('function')
  })
})
