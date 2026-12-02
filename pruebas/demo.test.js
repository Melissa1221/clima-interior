// RNF-30 · HU-26 Esc. 2: la demo se puede modificar y restablecer sin tocar el diario de la persona
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { CLAVE_DEMO, cambiarClimaDemo, conCambios, hayCambios, leerCambiosDemo, restablecerDemo } from '../src/datos/demo.js'

const memoria = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }
}
const DEMO = [{ id: 'a', fecha: '2026-09-08', clima: 'lluvia' }, { id: 'b', fecha: '2026-09-09', clima: 'soleado' }]
const DIARIO = JSON.stringify({ registros: [{ fecha: '2026-12-01', clima: 'niebla' }] })

beforeEach(() => {
  vi.stubGlobal('localStorage', memoria())
  localStorage.setItem('clima-interior:perfil', DIARIO)
})

describe('demo restablecible', () => {
  it('sin cambios, la demo es la original', () => {
    expect(leerCambiosDemo()).toEqual({})
    expect(conCambios(DEMO, leerCambiosDemo())).toEqual(DEMO)
  })

  it('cambiar el clima de un día se guarda aparte y se ve encima de la demo', () => {
    const cambios = cambiarClimaDemo({}, DEMO[0], 'tormenta')
    expect(leerCambiosDemo()).toEqual({ a: { clima: 'tormenta' } })
    expect(conCambios(DEMO, cambios).map((r) => r.clima)).toEqual(['tormenta', 'soleado'])
    expect(DEMO[0].clima).toBe('lluvia') // los originales no se tocan
    expect(hayCambios(cambios)).toBe(true)
  })

  it('volver al clima original deshace el cambio', () => {
    const cambios = cambiarClimaDemo(cambiarClimaDemo({}, DEMO[0], 'tormenta'), DEMO[0], 'lluvia')
    expect(cambios).toEqual({})
    expect(localStorage.getItem(CLAVE_DEMO)).toBeNull()
  })

  it('restablecer vuelve al estado inicial y el diario no cambia', () => {
    cambiarClimaDemo(cambiarClimaDemo({}, DEMO[0], 'tormenta'), DEMO[1], 'niebla')
    expect(restablecerDemo()).toEqual({})
    expect(conCambios(DEMO, leerCambiosDemo())).toEqual(DEMO)
    expect(localStorage.getItem('clima-interior:perfil')).toBe(DIARIO)
  })

  it('ignora datos dañados', () => {
    localStorage.setItem(CLAVE_DEMO, '{roto')
    expect(leerCambiosDemo()).toEqual({})
    localStorage.setItem(CLAVE_DEMO, '[1,2]')
    expect(leerCambiosDemo()).toEqual({})
  })
})
