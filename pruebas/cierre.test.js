import { describe, it, expect, beforeEach, vi } from 'vitest'
import { duracionExhalacion, EXHALACION, FRASES_CIERRE, fraseDeCierre, HORA_CIERRE, ofrecerCierre, pasoInicialCierre, tresPalabras } from '../src/datos/cierre.js'
import { guardarCierre, leerPerfil, perfilInicial } from '../src/datos/perfil.js'

const hoy = '2026-12-02'

describe('tres palabras del día (HU-14 Esc. 1)', () => {
  it('las más repetidas de lo que contaste, sin palabras vacías', () => {
    const r = [{ clima: 'lluvia', transcripcion: 'Hoy tuve parcial de cálculo. El parcial estuvo largo, pero después cociné con mi hermana.', emocion_declarada: ['cansancio'] }]
    expect(tresPalabras(r)).toEqual(['parcial', 'tuve', 'cálculo'])
  })
  it('sin relato: tus emociones y el clima; nunca más de tres', () => {
    expect(tresPalabras([{ clima: 'niebla', emocion_declarada: ['calma', 'no sé'], transcripcion: null }])).toEqual(['calma', 'niebla'])
    expect(tresPalabras([{ clima: 'soleado', emocion_declarada: ['alegría', 'alivio', 'gratitud'] }])).toHaveLength(3)
    expect(tresPalabras([])).toEqual([])
  })
  it('los datos de ejemplo ya traen sus tres palabras', () => {
    expect(tresPalabras([{ clima: 'soleado', tres_palabras: ['hermana', 'cocinar', 'llamada'] }])).toEqual(['hermana', 'cocinar', 'llamada'])
  })
})

describe('exhalación y frase de cierre', () => {
  it('reutiliza el ritmo lento del Refugio, 3 veces: medio minuto', () => {
    expect(EXHALACION.fases).toEqual([['Inhala…', 4], ['Exhala…', 6]])
    expect(duracionExhalacion()).toBe(30)
  })
  it('una frase por día, siempre la misma ese día, sin culpa ni metas', () => {
    expect(fraseDeCierre(hoy)).toBe(fraseDeCierre(hoy))
    expect(FRASES_CIERRE).toContain(fraseDeCierre(hoy))
    for (const f of FRASES_CIERRE) expect(f).not.toMatch(/racha|deberías|meta|fallaste|tienes que/i)
  })
})

describe('cuándo se ofrece y se retoma el ritual', () => {
  it('desde el inicio por la noche, solo si ya guardaste algo hoy', () => {
    expect(ofrecerCierre({ cierre: null, hoy, hora: HORA_CIERRE, guardadoHoy: true })).toBe('ofrecer')
    expect(ofrecerCierre({ cierre: null, hoy, hora: 15, guardadoHoy: true })).toBeNull()
    expect(ofrecerCierre({ cierre: null, hoy, hora: 22, guardadoHoy: false })).toBeNull()
  })
  it('si lo cerraste o lo saltaste hoy, no insiste; un cierre de ayer no cuenta', () => {
    expect(ofrecerCierre({ cierre: { fecha: hoy, paso: 'hecho' }, hoy, hora: 22, guardadoHoy: true })).toBeNull()
    expect(ofrecerCierre({ cierre: { fecha: '2026-12-01', paso: 'hecho' }, hoy, hora: 22, guardadoHoy: true })).toBe('ofrecer')
  })
  it('a medias: se retoma en el paso donde quedó, a cualquier hora (HU-14 Esc. 2)', () => {
    const cierre = { fecha: hoy, paso: 'exhalar' }
    expect(ofrecerCierre({ cierre, hoy, hora: 8, guardadoHoy: true })).toBe('retomar')
    expect(pasoInicialCierre(cierre, hoy)).toBe('exhalar')
    expect(pasoInicialCierre({ fecha: '2026-12-01', paso: 'exhalar' }, hoy)).toBe('palabras')
    expect(pasoInicialCierre(null, hoy)).toBe('palabras')
  })
})

describe('el paso del ritual se guarda en el teléfono', () => {
  // Node 25 trae un localStorage global propio que tapa el de jsdom
  const memoria = new Map()
  beforeEach(() => {
    memoria.clear()
    vi.stubGlobal('localStorage', { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) })
  })
  it('persiste solo la fecha y el paso, sin las palabras', () => {
    expect(perfilInicial().cierre).toBeNull()
    guardarCierre(perfilInicial(), { fecha: hoy, paso: 'exhalar' })
    expect(leerPerfil().cierre).toEqual({ fecha: hoy, paso: 'exhalar' })
  })
})
