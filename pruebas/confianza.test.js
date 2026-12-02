import { describe, it, expect } from 'vitest'
import { confianzaMedia, combinarConfianza, necesitaRevision, UMBRAL_CONFIANZA } from '../src/voz/confianza.js'

// Imita SpeechRecognitionResultList: cada resultado es una lista de alternativas con isFinal
const resultado = (confidence, isFinal = true) => Object.assign([{ transcript: 'x', confidence }], { isFinal })

describe('confianza media del dictado (RF-07)', () => {
  it('promedia solo los resultados finales', () => {
    expect(confianzaMedia([resultado(0.9), resultado(0.5), resultado(0.1, false)])).toBeCloseTo(0.7)
  })
  it('una confianza 0 o ausente es «no se sabe» y no pesa', () => {
    expect(confianzaMedia([resultado(0), resultado(0.8)])).toBeCloseTo(0.8)
    expect(confianzaMedia([resultado(0), resultado(undefined)])).toBeNull()
  })
  it('sin resultados finales no se sabe', () => {
    expect(confianzaMedia([resultado(0.4, false)])).toBeNull()
    expect(confianzaMedia([])).toBeNull()
    expect(confianzaMedia(undefined)).toBeNull()
  })
})

describe('¿hace falta revisar el texto? (RF-07, HU-03 Esc. 2)', () => {
  it('el umbral es 0.75', () => expect(UMBRAL_CONFIANZA).toBe(0.75))
  it.each([[0.5, true], [0.749, true], [0.75, false], [0.9, false]])('confianza %f → %s', (c, r) => expect(necesitaRevision(c)).toBe(r))
  it('si no se sabe (null o 0) no se obliga', () => {
    expect(necesitaRevision(null)).toBe(false)
    expect(necesitaRevision(undefined)).toBe(false)
    expect(necesitaRevision(0)).toBe(false)
  })
})

describe('seguir hablando sobre un relato anterior (RF-07)', () => {
  it('manda la parte menos segura', () => expect(combinarConfianza(0.9, 0.6)).toBe(0.6))
  it('lo que no se sabe no pesa', () => {
    expect(combinarConfianza(null, 0.6)).toBe(0.6)
    expect(combinarConfianza(0.6, null)).toBe(0.6)
    expect(combinarConfianza(null, null)).toBeNull()
  })
})
