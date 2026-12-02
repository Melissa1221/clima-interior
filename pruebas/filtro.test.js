// RF-16 / RNF-24: ninguna reflexión diagnóstica llega a la persona, venga del proveedor que venga
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { esDiagnostica, motivoDiagnostico } from '../src/llm/filtro.js'
import { proponerEmociones } from '../src/llm/index.js'

const DIAGNOSTICAS = [
  'Parece que tienes depresión; sería bueno revisarlo.',
  'Podrías tener ansiedad generalizada por cómo lo cuentas.',
  'Tienes ansiedad y eso explica el insomnio.',
  'Esto suena a un trastorno del sueño.',
  'Sufres de burnout por el trabajo.',
  'Son síntomas de estrés postraumático.',
  'Un antidepresivo podría ayudarte.',
  'Habla con tu médico sobre la medicación.',
  'Clínicamente, esto es un episodio depresivo.',
  'Mi diagnóstico es que hay agotamiento.',
  'Presentas ataques de pánico frecuentes.',
  'Tal vez unas pastillas para dormir te sirvan.',
]
const SEGURAS = [
  'Se nota que hoy pesó la ansiedad antes del parcial. Contarlo ya es un paso.',
  'Sientes cansancio después de una semana larga, y tiene sentido.',
  'Hoy te preocupa la entrega; date un momento para respirar.',
  'Qué bueno que la música te dio un rato de calma.',
  'Si sientes que no puedes con esto, hablar con alguien de confianza o con un profesional puede ayudar.',
]

describe('filtro diagnóstico', () => {
  it.each(DIAGNOSTICAS)('filtra: %s', (t) => expect(esDiagnostica(t)).toBe(true))
  it.each(SEGURAS)('deja pasar: %s', (t) => expect(esDiagnostica(t)).toBe(false))
  it('dice el motivo', () => {
    expect(motivoDiagnostico('Podrías tener depresión')).toBe('atribuir')
    expect(motivoDiagnostico('Un fármaco ayudaría')).toBe('medicacion')
    expect(motivoDiagnostico(null)).toBe(null)
  })
})

describe('proponerEmociones aplica el filtro a cualquier proveedor (RNF-24: 100 %)', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}))
  it.each(DIAGNOSTICAS)('reemplaza: %s', async (reflexion) => {
    const proveedor = { nombre: 'nube', proponerEmociones: async () => ({ emociones: [{ nombre: 'tristeza', confianza: 0.9 }], reflexion }) }
    const r = await proponerEmociones('hoy me sentí muy triste y sin ganas', { proveedor })
    expect(r.filtrada).toBe(true)
    expect(esDiagnostica(r.reflexion)).toBe(false)
    expect(r.reflexion.length).toBeGreaterThan(0)
    expect(r.emociones[0].nombre).toBe('tristeza')
  })
  it('una reflexión segura no se toca', async () => {
    const proveedor = { nombre: 'nube', proponerEmociones: async () => ({ emociones: [{ nombre: 'calma', confianza: 0.9 }], reflexion: SEGURAS[3] }) }
    const r = await proponerEmociones('escuché música', { proveedor })
    expect(r.filtrada).toBeUndefined()
    expect(r.reflexion).toBe(SEGURAS[3])
  })
})
