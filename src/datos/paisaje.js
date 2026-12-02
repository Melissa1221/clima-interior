// Paisaje que evoluciona con el uso (RF-22, HU-08). Si un mismo cielo se repite en tus últimos días, la paleta
// del paisaje toma un tono que lo acompaña. Nunca intensifica un día pesado: la tormenta y la niebla dan un tono
// más suave, no más oscuro. Lógica pura; el perfil decide si se usa (categoría «Preferencias del paisaje»).
import { CLIMAS } from './climas.js'

export const MIN_REPETICIONES = 3
export const ULTIMOS = 7

// Velo de color sobre el cielo: poca opacidad para no tocar el contraste de los textos
export const TONOS = {
  calido: { nombre: 'más cálido', color: '#F6C98A', opacidad: 0.16 },
  fresco: { nombre: 'más fresco', color: '#A9C4D6', opacidad: 0.14 },
  suave: { nombre: 'más suave', color: '#F1EBE0', opacidad: 0.22 },
}
const TONO_DE = { soleado: 'calido', nublado: 'fresco', lluvia: 'fresco', niebla: 'suave', tormenta: 'suave' }

const etiqueta = (id) => CLIMAS.find((c) => c.id === id)?.etiqueta ?? id

// El tono que corresponde a tus últimos días, o null si ningún cielo se repite lo suficiente.
// Devuelve también la fuente, para anotarla en «Lo que cambió por su cuenta».
export function tonoAprendido(registros = [], { ultimos = ULTIMOS, minimo = MIN_REPETICIONES } = {}) {
  const recientes = registros.slice(-ultimos).map((r) => r.clima).filter((c) => TONO_DE[c])
  const cuenta = {}
  for (const c of recientes) cuenta[c] = (cuenta[c] ?? 0) + 1
  // empate: gana el más reciente
  const [clima, veces] = Object.entries(cuenta).sort((a, b) => b[1] - a[1] || recientes.lastIndexOf(b[0]) - recientes.lastIndexOf(a[0]))[0] ?? []
  if (!clima || veces < minimo) return null
  return { tono: TONO_DE[clima], clima, veces, de: recientes.length, fuente: `Tu cielo fue «${etiqueta(clima)}» en ${veces} de tus últimos ${recientes.length} días` }
}

export const tonoDe = (id) => TONOS[id] ?? null
