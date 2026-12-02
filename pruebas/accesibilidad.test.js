import { describe, it, expect, vi, afterEach } from 'vitest'
import { detectarOrden, limitarPalabras, vibrar, sistemaPideMenosMovimiento, textoPredecible, oraciones, palabrasDe } from '../src/datos/accesibilidad.js'

afterEach(() => vi.unstubAllGlobals())

describe('detectarOrden', () => {
  it('reconoce «terminar» al final y lo quita del texto', () =>
    expect(detectarOrden('hoy fue un día largo terminar')).toEqual({ orden: 'terminar', texto: 'hoy fue un día largo' }))
  it('acepta mayúsculas, tildes y puntuación', () =>
    expect(detectarOrden('Estoy cansada. Salir por hoy!').orden).toBe('salir'))
  it('reconoce «pausar» y «ayuda»', () => {
    expect(detectarOrden('un momento, pausar').orden).toBe('pausar')
    expect(detectarOrden('ayuda').orden).toBe('ayuda')
  })
  it('no confunde una palabra parecida en medio de la frase', () => {
    expect(detectarOrden('quiero terminar mi tarea pronto').orden).toBe(null)
    expect(detectarOrden('necesito ayuda con mi tarea').orden).toBe(null)
  })
  it('sin orden devuelve el texto igual', () => expect(detectarOrden('día tranquilo')).toEqual({ orden: null, texto: 'día tranquilo' }))
})

describe('limitarPalabras', () => {
  it('no toca los textos cortos', () => expect(limitarPalabras('una dos tres', 80)).toBe('una dos tres'))
  it('corta en el máximo y marca que hay más', () => {
    const t = limitarPalabras(Array.from({ length: 100 }, (_, i) => `p${i}`).join(' '), 80)
    expect(t.endsWith('p79…')).toBe(true)
    expect(t.split(/\s+/)).toHaveLength(80)
  })
})

// RNF-10 · HU-20: en modo predecible, ninguna oración pasa de 15 palabras ni el texto de 80
describe('textoPredecible', () => {
  const largo = (n, p = 'palabra') => Array.from({ length: n }, (_, i) => `${p}${i}`).join(' ')
  const cumple = (t) => {
    expect(palabrasDe(t)).toBeLessThanOrEqual(80)
    for (const o of oraciones(t)) expect(palabrasDe(o)).toBeLessThanOrEqual(15)
  }

  it('no toca un texto que ya cumple', () =>
    expect(textoPredecible('Hoy fue un día pesado. Te escucho.')).toBe('Hoy fue un día pesado. Te escucho.'))

  it('parte una oración larga en la coma, sin perder palabras', () => {
    const t = textoPredecible('Hoy tuviste clase temprano y el tráfico te quitó energía, y aun así llegaste a tiempo y rendiste la práctica completa.')
    expect(t).toBe('Hoy tuviste clase temprano y el tráfico te quitó energía. Y aun así llegaste a tiempo y rendiste la práctica completa.')
    cumple(t)
  })

  it('sin comas, corta cada 15 palabras', () => {
    const t = textoPredecible(`${largo(40)}.`)
    expect(oraciones(t).map(palabrasDe)).toEqual([15, 15, 10])
    expect(palabrasDe(t)).toBe(40)
    cumple(t)
  })

  it('una respuesta de 140 palabras queda en 80 como máximo y con oraciones cortas (HU-20 Esc. 2)', () => {
    const t = textoPredecible(`${largo(70)}, ${largo(70, 'otra')}.`)
    cumple(t)
    expect(palabrasDe(t)).toBe(80)
    expect(t.endsWith('…')).toBe(true)
  })

  it('respeta los signos de pregunta y exclamación', () => {
    const t = textoPredecible('¿Te diste un momento para ti hoy, aunque fuera corto, entre tantas clases, tareas y pendientes de la semana?')
    cumple(t)
    expect(t.startsWith('¿Te diste')).toBe(true)
  })

  it('texto vacío', () => expect(textoPredecible('')).toBe(''))
})

describe('vibrar', () => {
  it('vibra con el patrón si la persona lo dejó activo', () => {
    const fn = vi.fn(() => true)
    vi.stubGlobal('navigator', { vibrate: fn })
    expect(vibrar({ vibrar: true })).toBe(true)
    expect(fn).toHaveBeenCalledWith([120, 60, 120])
  })
  it('no vibra si está apagado o el dispositivo no puede', () => {
    const fn = vi.fn()
    vi.stubGlobal('navigator', { vibrate: fn })
    expect(vibrar({ vibrar: false })).toBe(false)
    expect(fn).not.toHaveBeenCalled()
    vi.stubGlobal('navigator', {})
    expect(vibrar({ vibrar: true })).toBe(false)
  })
})

describe('sistemaPideMenosMovimiento', () => {
  it('lee la preferencia del sistema', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    expect(sistemaPideMenosMovimiento()).toBe(true)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    expect(sistemaPideMenosMovimiento()).toBe(false)
  })
})
