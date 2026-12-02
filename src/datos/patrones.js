// Patrones del historial (RF-17, HU-07) y «Tu cielo de la semana» (RF-43, HU-31).
// Solo DESCRIBEN lo que se repite en los registros: nunca evalúan («mejor», «peor»), nunca diagnostican y
// nunca hablan de rachas. Con pocos datos no se inventa nada: cada patrón se apoya en 3 días o más.
import { CLIMAS } from './climas.js'

export const MIN_DIAS_PATRON = 3

const DIAS_PLURAL = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados']
// Franjas del día. Solo se compara entre franjas si la persona registra en más de una (si siempre escribe de
// noche, «de noche aparece más X» sería obvio y no diría nada).
export const FRANJAS = [
  { id: 'madrugada', desde: 0, hasta: 5, texto: 'De madrugada' },
  { id: 'manana', desde: 6, hasta: 11, texto: 'En las mañanas' },
  { id: 'tarde', desde: 12, hasta: 18, texto: 'En las tardes' },
  { id: 'noche', desde: 19, hasta: 23, texto: 'En las noches' },
]
// El clima como sujeto («lo que más se repite es la niebla») y tras «más» («los lunes aparece más niebla»)
const CON_ARTICULO = { soleado: 'el sol', nublado: 'el cielo nublado', lluvia: 'la lluvia', tormenta: 'la tormenta', niebla: 'la niebla', neutral: 'el cielo neutro' }
const SIN_ARTICULO = { soleado: 'sol', nublado: 'cielo nublado', lluvia: 'lluvia', tormenta: 'tormenta', niebla: 'niebla', neutral: 'cielo neutro' }
const ORDEN = [...CLIMAS.map((c) => c.id), 'neutral']

const diaDeSemana = (fecha) => new Date(`${fecha}T12:00:00`).getDay()
export function franjaDe(hora) {
  const h = Number(String(hora ?? '').slice(0, 2))
  if (!hora || Number.isNaN(h)) return null
  return FRANJAS.find((f) => h >= f.desde && h <= f.hasta)?.id ?? null
}
const climaVisto = (clima, neutral) => (neutral && clima === 'tormenta' ? 'neutral' : clima)
// En el diario es una lista; en los datos de ejemplo, un texto. «No sé» no es una emoción que contar.
const emocionesDe = (r) => [].concat(r.emocion_declarada ?? [])
  .map((e) => String(e).trim().toLowerCase()).filter((e) => e && e !== 'no sé')
const veces = (n, uno = 'día', varios = 'días') => `${n} ${n === 1 ? uno : varios}`

// Agrupa en mapa clave → conjunto de fechas (se cuentan días, no registros: dos registros el mismo día pesan uno)
function agrupar(registros, claves) {
  const mapa = new Map()
  for (const r of registros) {
    for (const k of claves(r)) {
      if (k == null) continue
      if (!mapa.has(k)) mapa.set(k, new Set())
      mapa.get(k).add(r.fecha)
    }
  }
  return mapa
}
// El más repetido (empates: el que aparece antes en `orden`, o el primero que se vio)
function masRepetido(mapa, orden = []) {
  const pos = (k) => (orden.includes(k) ? orden.indexOf(k) : orden.length)
  return [...mapa.entries()].map(([k, f]) => ({ clave: k, fechas: [...f].sort() }))
    .sort((a, b) => b.fechas.length - a.fechas.length || pos(a.clave) - pos(b.clave))[0] ?? null
}

// Patrón de una clave por grupo (día de la semana o franja): cuenta solo si se repite en 3 días o más y
// aparece estrictamente más en ese grupo que en cualquier otro.
function masEnUnGrupo(registros, claveDe, grupoDe, orden) {
  const cuenta = new Map() // `${clave}|${grupo}` → Set(fechas)
  for (const r of registros) {
    const g = grupoDe(r)
    if (g == null) continue
    for (const k of claveDe(r)) {
      const id = `${k}|${g}`
      if (!cuenta.has(id)) cuenta.set(id, new Set())
      cuenta.get(id).add(r.fecha)
    }
  }
  const candidatos = []
  for (const [id, fechas] of cuenta) {
    const [k, g] = id.split('|')
    if (fechas.size < MIN_DIAS_PATRON) continue
    const otros = [...cuenta].filter(([o]) => o.startsWith(`${k}|`) && o !== id).map(([, f]) => f.size)
    if (otros.every((n) => n < fechas.size)) candidatos.push({ clave: k, grupo: g, fechas: [...fechas].sort() })
  }
  const pos = (k) => (orden.includes(k) ? orden.indexOf(k) : orden.length)
  return candidatos.sort((a, b) => b.fechas.length - a.fechas.length || pos(a.clave) - pos(b.clave))[0] ?? null
}

// Patrones de un conjunto de registros (los del historial visible). Devuelve cuántos días hay, cuántos
// faltan para mostrar patrones y la lista; cada patrón trae las fechas que lo sostienen (3 o más).
export function patrones(registros = [], { neutral = false } = {}) {
  const conFecha = registros.filter((r) => r?.fecha && r.clima)
  const dias = new Set(conFecha.map((r) => r.fecha)).size
  const faltan = Math.max(0, MIN_DIAS_PATRON - dias)
  if (faltan) return { dias, faltan, lista: [] }

  const clima = (r) => [climaVisto(r.clima, neutral)]
  const lista = []

  const c = masRepetido(agrupar(conFecha, clima), ORDEN)
  if (c && c.fechas.length >= MIN_DIAS_PATRON) {
    lista.push({ id: 'clima', texto: `Lo que más se repite en tu cielo es ${CON_ARTICULO[c.clave]}: ${c.fechas.length} de ${dias} días.`, fechas: c.fechas })
  }

  const e = masRepetido(agrupar(conFecha, emocionesDe))
  if (e && e.fechas.length >= MIN_DIAS_PATRON) {
    lista.push({ id: 'emocion', texto: `La palabra que más elegiste es «${e.clave}»: en ${veces(e.fechas.length)}.`, fechas: e.fechas })
  }

  const d = masEnUnGrupo(conFecha, clima, (r) => diaDeSemana(r.fecha), ORDEN)
  if (d) {
    const dia = DIAS_PLURAL[d.grupo]
    const conRegistro = new Set(conFecha.filter((r) => diaDeSemana(r.fecha) === Number(d.grupo)).map((r) => r.fecha)).size
    lista.push({ id: 'dia', texto: `Los ${dia} aparece más ${SIN_ARTICULO[d.clave]}: ${d.fechas.length} de ${conRegistro} ${dia} con registro.`, fechas: d.fechas })
  }

  const franjasUsadas = new Set(conFecha.map((r) => franjaDe(r.hora)).filter(Boolean))
  if (franjasUsadas.size > 1) {
    const f = masEnUnGrupo(conFecha, emocionesDe, (r) => franjaDe(r.hora), [])
    if (f) {
      const franja = FRANJAS.find((x) => x.id === f.grupo)
      lista.push({ id: 'franja', texto: `${franja.texto} aparece más «${f.clave}»: en ${veces(f.fechas.length)}.`, fechas: f.fechas })
    }
  }
  return { dias, faltan: 0, lista }
}

// «Tu cielo de la semana»: los últimos 7 días (con o sin registro) y un patrón descriptivo con 3 días o más.
// `semana` es la forma de treintaDias: [{ fecha, r }] (r = último registro del día o undefined).
export function cieloDeLaSemana(semana = [], { neutral = false } = {}) {
  const dias = semana.map(({ fecha, r }) => ({ fecha, clima: r ? climaVisto(r.clima, neutral) : null }))
  const registrados = dias.filter((d) => d.clima).length
  const faltan = Math.max(0, MIN_DIAS_PATRON - registrados)
  if (faltan) return { dias, registrados, faltan, patron: null }
  const cuenta = {}
  for (const d of dias) if (d.clima) cuenta[d.clima] = (cuenta[d.clima] ?? 0) + 1
  const max = Math.max(...Object.values(cuenta))
  const top = ORDEN.filter((k) => cuenta[k] === max)
  let patron
  if (max < 2) {
    patron = `Esta semana tu cielo fue variado: ${Object.keys(cuenta).length} climas distintos en ${registrados} días.`
  } else if (top.length === 1) {
    patron = `Esta semana lo que más se repitió fue ${CON_ARTICULO[top[0]]}: ${max} de ${registrados} días con registro.`
  } else {
    const nombres = top.map((k) => CON_ARTICULO[k])
    patron = `Esta semana se repitieron ${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}: ${max} días cada uno.`
  }
  return { dias, registrados, faltan: 0, patron }
}

// Texto para cuando aún no hay datos: dice cuántos faltan, sin apuro y sin inventar patrones
export const textoFaltan = (faltan) => (faltan === 1 ? 'falta 1 día' : `faltan ${faltan} días`)
