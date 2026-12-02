// RNF-29: la app entiende cómo hablamos en Perú, también sin IA (reglas del respaldo local)
import { describe, it, expect } from 'vitest'
import { emocionesPorReglas } from '../src/llm/proveedores.js'

const CASOS = [
  ['estoy palteado por la expo de mañana', 'ansiedad'],
  ['qué palta, me olvidé la tarea', 'ansiedad'],
  ['estoy asada con el profe', 'frustración'],
  ['qué piña, se me fue el bus', 'frustración'],
  ['qué roche lo que pasó en clase', 'frustración'],
  ['me jalaron en el parcial', 'preocupación'],
  ['estoy reventada, no paré en todo el día', 'cansancio'],
  ['ando sin pilas', 'cansancio'],
  ['estoy bajoneado desde ayer', 'tristeza'],
  ['ando medio depre', 'tristeza'],
  ['la salida estuvo bacán', 'alegría'],
  ['qué chévere que aprobé', 'alegría'],
  ['estuvo bravazo el concierto', 'alegría'],
  ['hoy fue un día tranqui', 'calma'],
]

describe('jerga peruana (RNF-29)', () => {
  it.each(CASOS)('«%s» → %s', (texto, emocion) => {
    const fuertes = emocionesPorReglas(texto).filter((e) => e.confianza > 0.5).map((e) => e.nombre)
    expect(fuertes).toContain(emocion)
  })
})
