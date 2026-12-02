// RF-22 · HU-08: el paisaje evoluciona con el uso, anota de dónde salió el cambio y se puede apagar
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { tonoAprendido, TONOS } from '../src/datos/paisaje.js'
import { cambiarCategoria, guardarRegistro, perfilInicial, tonoDelPaisaje } from '../src/datos/perfil.js'
import { lomas } from '../src/mundo/dibujo.js'

const dias = (...climas) => climas.map((clima, i) => ({ fecha: `2026-11-${10 + i}`, hora: '20:00', clima }))

describe('tonoAprendido', () => {
  it('con pocos días no cambia nada', () => {
    expect(tonoAprendido([])).toBeNull()
    expect(tonoAprendido(dias('soleado', 'soleado'))).toBeNull()
  })
  it('tres días soleados entre los últimos dan un tono más cálido, con su fuente', () => {
    const t = tonoAprendido(dias('lluvia', 'soleado', 'nublado', 'soleado', 'soleado'))
    expect(t.tono).toBe('calido')
    expect(t.fuente).toBe('Tu cielo fue «Soleado» en 3 de tus últimos 5 días')
  })
  it('lluvia o nublado dan un tono fresco', () => {
    expect(tonoAprendido(dias('lluvia', 'lluvia', 'lluvia')).tono).toBe('fresco')
  })
  it('las tormentas nunca oscurecen el paisaje: dan un tono más suave', () => {
    expect(tonoAprendido(dias('tormenta', 'tormenta', 'tormenta')).tono).toBe('suave')
    expect(TONOS.suave.opacidad).toBeLessThan(0.3)
  })
  it('solo cuentan los últimos 7 días', () => {
    expect(tonoAprendido(dias('soleado', 'soleado', 'soleado', 'niebla', 'lluvia', 'nublado', 'niebla', 'lluvia', 'nublado', 'tormenta'))).toBeNull()
  })
})

describe('perfil y paisaje', () => {
  beforeEach(() => vi.stubGlobal('localStorage', { setItem() {}, getItem: () => null }))
  const guardar = (p, clima) => guardarRegistro(p, { fecha: '2026-12-01', hora: '20:00', clima, emocion_declarada: null })

  it('al tercer día soleado el paisaje se vuelve cálido y queda anotado por qué', () => {
    let p = perfilInicial()
    for (let i = 0; i < 2; i++) p = guardar(p, 'soleado')
    expect(tonoDelPaisaje(p)).toBeNull()
    p = guardar(p, 'soleado')
    expect(tonoDelPaisaje(p)).toBe('calido')
    expect(p.cambios.at(-1)).toMatchObject({ que: 'Tu paisaje se volvió más cálido', fuente: 'Tu cielo fue «Soleado» en 3 de tus últimos 3 días' })
    // un cuarto día igual no repite la nota
    expect(guardar(p, 'soleado').cambios).toHaveLength(p.cambios.length)
  })
  it('apagar «Preferencias del paisaje» vuelve a los colores de siempre y olvida el tono', () => {
    let p = perfilInicial()
    for (let i = 0; i < 3; i++) p = guardar(p, 'lluvia')
    p = cambiarCategoria(p, 'paisaje', false)
    expect(tonoDelPaisaje(p)).toBeNull()
    expect(p.aprendido.paisaje).toBeNull()
    expect(p.cambios.at(-1).que).toBe('Apagaste: Preferencias del paisaje')
    // apagado, tampoco aprende
    p = guardar(p, 'lluvia')
    expect(p.aprendido.paisaje).toBeNull()
  })
  it('el dibujo lleva el velo del tono solo si hay tono', () => {
    expect(lomas({ cielo: 'nublado' })).not.toContain('mundo__tono')
    expect(lomas({ cielo: 'nublado', tono: TONOS.calido })).toContain(`fill="${TONOS.calido.color}"`)
  })
})
