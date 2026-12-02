// RNF-17 · HU-01 Esc. 3: si el paisaje no llega a 30 FPS durante 3 s, la app pasa sola al modo liviano
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { crearDecisorFPS, FPS_MINIMO, SOSTENIDO_MS } from '../src/mundo/rendimiento.js'
import { perfilInicial, registrarPaisajeLiviano } from '../src/datos/perfil.js'

// Simula `segundos` de cuadros a `fps` desde `t0` y devuelve el primer ms en que el decisor pidió aligerar
function correr(decisor, fps, segundos, t0 = 0) {
  const paso = 1000 / fps
  let t = t0
  while (t <= t0 + segundos * 1000) {
    if (decisor.cuadro(t)) return t
    t += paso
  }
  return null
}

describe('decisor de FPS', () => {
  it('a 60 FPS nunca aligera', () => {
    expect(correr(crearDecisorFPS(), 60, 20)).toBeNull()
  })
  it('justo en 30 FPS tampoco', () => {
    expect(correr(crearDecisorFPS(), 31, 20)).toBeNull()
  })
  it('a 20 FPS sostenidos aligera después de 3 s con datos (y no antes)', () => {
    const t = correr(crearDecisorFPS(), 20, 10)
    expect(t).not.toBeNull()
    expect(t).toBeGreaterThanOrEqual(SOSTENIDO_MS)
    expect(t).toBeLessThan(SOSTENIDO_MS + 1500)
  })
  it('una caída corta no basta: 2 s lentos y luego fluido', () => {
    const d = crearDecisorFPS()
    expect(correr(d, 20, 2)).toBeNull()
    expect(correr(d, 60, 10, 2050)).toBeNull()
    expect(d.liviano).toBe(false)
  })
  it('una pausa larga (pestaña oculta) no cuenta como lentitud', () => {
    const d = crearDecisorFPS()
    correr(d, 60, 2)
    expect(d.cuadro(2000 + 8000)).toBe(false)
    expect(correr(d, 60, 5, 10016)).toBeNull()
  })
  it('una vez liviano, se queda liviano y reporta los FPS medidos', () => {
    const d = crearDecisorFPS()
    correr(d, 15, 10)
    expect(d.liviano).toBe(true)
    expect(d.fps).toBeLessThan(FPS_MINIMO)
    expect(d.cuadro(99999)).toBe(true)
  })
})

describe('perfil: modo liviano', () => {
  beforeEach(() => vi.stubGlobal('localStorage', { setItem() {}, getItem: () => null }))
  it('se guarda una sola vez y anota la fuente del cambio', () => {
    const p = registrarPaisajeLiviano(perfilInicial(), 18)
    expect(p.aprendido.paisajeLiviano).toBe(true)
    expect(p.cambios.at(-1).que).toMatch(/Paisaje liviano/)
    expect(p.cambios.at(-1).fuente).toMatch(/18 cuadros por segundo/)
    expect(registrarPaisajeLiviano(p, 10).cambios).toHaveLength(1)
  })
})
