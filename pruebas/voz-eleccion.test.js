// RF-09: la lectura usa la mejor voz en español del equipo y nunca una voz de juguete
import { describe, it, expect } from 'vitest'
import { elegirVoz } from '../src/voz/eleccion-voz.js'

const v = (name, lang, localService = true) => ({ name, lang, localService })

describe('elegirVoz', () => {
  it('prefiere una voz natural latina', () => {
    const voces = [v('Jorge', 'es-ES'), v('Grandpa (Spanish (Mexico))', 'es-MX'), v('Paulina', 'es-MX'), v('Samantha', 'en-US')]
    expect(elegirVoz(voces).name).toBe('Paulina')
  })
  it('en Chrome toma la voz de Google', () => {
    expect(elegirVoz([v('Eddy (Español (México))', 'es-MX'), v('Google español de Estados Unidos', 'es-US', false)]).name).toBe('Google español de Estados Unidos')
  })
  it('nunca elige voces de juguete', () => {
    expect(elegirVoz([v('Grandma', 'es-MX'), v('Rocko', 'es-ES'), v('Whisper', 'es-ES')])).toBe(null)
  })
  it('sin voces en español no fuerza ninguna', () => {
    expect(elegirVoz([v('Samantha', 'en-US')])).toBe(null)
    expect(elegirVoz()).toBe(null)
  })
})
