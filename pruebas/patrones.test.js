import { describe, it, expect } from 'vitest'
import { cieloDeLaSemana, franjaDe, MIN_DIAS_PATRON, patrones, textoFaltan } from '../src/datos/patrones.js'
import { treintaDias } from '../src/datos/historial.js'

const reg = (fecha, clima, emocion = null, hora = '21:00') => ({ fecha, hora, clima, emocion_declarada: emocion })
// Palabras que juzgan o diagnostican: ningún patrón puede usarlas
const EVALUATIVO = /mejor|peor|bien|mal\b|racha|fall|deberías|trastorno|ansiedad generalizada|depresi|diagn/i

describe('patrones con al menos 3 días (RF-17, HU-07)', () => {
  it('con 2 registros no inventa patrones y dice cuántos faltan (Esc. 2)', () => {
    const r = patrones([reg('2026-11-02', 'niebla', ['calma']), reg('2026-11-03', 'niebla', ['calma'])])
    expect(r).toEqual({ dias: 2, faltan: 1, lista: [] })
    expect(patrones([]).faltan).toBe(MIN_DIAS_PATRON)
    expect(textoFaltan(1)).toBe('falta 1 día')
    expect(textoFaltan(3)).toBe('faltan 3 días')
  })

  it('dos registros el mismo día cuentan como un día', () => {
    const r = patrones([reg('2026-11-02', 'lluvia'), reg('2026-11-02', 'lluvia'), reg('2026-11-03', 'lluvia')])
    expect(r.dias).toBe(2)
    expect(r.lista).toEqual([])
  })

  it('«los lunes aparece más niebla», con los días que lo sostienen (Esc. 1)', () => {
    // 2, 9 y 16 de noviembre de 2026 son lunes; el resto de la semana, sol
    const registros = [
      reg('2026-11-02', 'niebla'), reg('2026-11-09', 'niebla'), reg('2026-11-16', 'niebla'),
      reg('2026-11-04', 'soleado'), reg('2026-11-05', 'soleado'), reg('2026-11-11', 'soleado'), reg('2026-11-12', 'niebla'),
    ]
    const dia = patrones(registros).lista.find((p) => p.id === 'dia')
    expect(dia.texto).toBe('Los lunes aparece más niebla: 3 de 3 lunes con registro.')
    expect(dia.fechas).toEqual(['2026-11-02', '2026-11-09', '2026-11-16'])
  })

  it('no hay patrón de día si el clima se reparte igual entre días', () => {
    const registros = [
      reg('2026-11-02', 'lluvia'), reg('2026-11-09', 'lluvia'), reg('2026-11-16', 'lluvia'),
      reg('2026-11-03', 'lluvia'), reg('2026-11-10', 'lluvia'), reg('2026-11-17', 'lluvia'),
    ]
    expect(patrones(registros).lista.find((p) => p.id === 'dia')).toBeUndefined()
  })

  it('clima y emoción más frecuentes, solo con 3 días o más', () => {
    const registros = [
      reg('2026-11-01', 'nublado', ['calma']), reg('2026-11-02', 'nublado', 'calma'), reg('2026-11-03', 'nublado', ['calma', 'cansancio']),
      reg('2026-11-04', 'lluvia', ['no sé']), reg('2026-11-05', 'soleado', null),
    ]
    const { lista } = patrones(registros)
    expect(lista.find((p) => p.id === 'clima').texto).toBe('Lo que más se repite en tu cielo es el cielo nublado: 3 de 5 días.')
    expect(lista.find((p) => p.id === 'emocion')).toMatchObject({ texto: 'La palabra que más elegiste es «calma»: en 3 días.', fechas: ['2026-11-01', '2026-11-02', '2026-11-03'] })
    // con 2 días de lo mismo no hay patrón de emoción
    expect(patrones(registros.slice(1)).lista.find((p) => p.id === 'emocion')).toBeUndefined()
  })

  it('franja horaria: solo si registras en más de una franja', () => {
    expect(franjaDe('07:30')).toBe('manana')
    expect(franjaDe('23:59')).toBe('noche')
    expect(franjaDe(null)).toBeNull()
    const deNoche = [1, 2, 3, 4].map((d) => reg(`2026-11-0${d}`, 'nublado', ['cansancio'], '22:00'))
    expect(patrones(deNoche).lista.find((p) => p.id === 'franja')).toBeUndefined()
    const mezcla = [...deNoche, reg('2026-11-05', 'soleado', ['alegría'], '08:00'), reg('2026-11-06', 'soleado', ['cansancio'], '08:00')]
    expect(patrones(mezcla).lista.find((p) => p.id === 'franja').texto).toBe('En las noches aparece más «cansancio»: en 4 días.')
  })

  it('modo neutral: la tormenta se nombra como cielo neutro', () => {
    const registros = [1, 2, 3].map((d) => reg(`2026-11-0${d}`, 'tormenta'))
    expect(patrones(registros, { neutral: true }).lista[0].texto).toMatch(/cielo neutro/)
    expect(patrones(registros).lista[0].texto).toMatch(/la tormenta/)
  })

  it('cada patrón se apoya en 3 días o más y ninguno juzga ni diagnostica', async () => {
    const demo = (await import('../public/demo/registros-30-dias.json', { with: { type: 'json' } })).default
    const { lista } = patrones(demo)
    expect(lista.length).toBeGreaterThan(0)
    for (const p of lista) {
      expect(p.fechas.length).toBeGreaterThanOrEqual(MIN_DIAS_PATRON)
      expect(p.texto).not.toMatch(EVALUATIVO)
    }
  })
})

describe('tu cielo de la semana (RF-43, HU-31)', () => {
  const hoy = new Date('2026-11-22T12:00:00') // domingo
  const semanaDe = (registros) => treintaDias(registros, { terminaHoy: true, hoy }).slice(-7)

  it('7 días en fila; el día sin registro queda despejado y no se habla de rachas (Esc. 2)', () => {
    const s = cieloDeLaSemana(semanaDe([reg('2026-11-16', 'lluvia'), reg('2026-11-17', 'lluvia'), reg('2026-11-18', 'soleado')]))
    expect(s.dias).toHaveLength(7)
    expect(s.dias.at(-2)).toEqual({ fecha: '2026-11-21', clima: null })
    expect(s.registrados).toBe(3)
    expect(s.patron).toBe('Esta semana lo que más se repitió fue la lluvia: 2 de 3 días con registro.')
    expect(s.patron).not.toMatch(EVALUATIVO)
  })

  it('con menos de 3 días en la semana no hay patrón, solo cuántos faltan', () => {
    const s = cieloDeLaSemana(semanaDe([reg('2026-11-20', 'niebla')]))
    expect(s).toMatchObject({ registrados: 1, faltan: 2, patron: null })
  })

  it('semana variada y empates', () => {
    expect(cieloDeLaSemana(semanaDe([reg('2026-11-16', 'lluvia'), reg('2026-11-17', 'soleado'), reg('2026-11-18', 'niebla')])).patron)
      .toBe('Esta semana tu cielo fue variado: 3 climas distintos en 3 días.')
    expect(cieloDeLaSemana(semanaDe(['16', '17', '18', '19'].map((d, i) => reg(`2026-11-${d}`, i % 2 ? 'soleado' : 'lluvia')))).patron)
      .toBe('Esta semana se repitieron el sol y la lluvia: 2 días cada uno.')
  })
})
