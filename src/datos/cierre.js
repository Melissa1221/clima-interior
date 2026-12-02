// Ritual de cierre (RF-30, HU-14 «Cerrar mi día con calma»): breve y opcional, al terminar el check-in o desde
// el inicio por la noche. Tres palabras del día, una exhalación guiada corta y una frase de cierre.
// Si se cierra la app a medias, el paso queda guardado y al volver se puede terminar (HU-14 Esc. 2).
// Solo se guarda en qué paso iba, nunca las palabras: se vuelven a sacar de los registros del día.
import { CLIMAS } from './climas.js'
import { RITMOS } from './refugio.js'

export const PASOS_CIERRE = ['palabras', 'exhalar', 'fin']
// Desde esta hora el inicio ofrece cerrar el día (si ya hay un registro de hoy)
export const HORA_CIERRE = 19

// La exhalación usa el mismo ritmo lento del Refugio (inhala 4 s, exhala 6 s), solo 3 veces: medio minuto
export const EXHALACION = { fases: RITMOS.lenta.fases, ciclos: 3 }
export const duracionExhalacion = () => EXHALACION.fases.reduce((s, [, seg]) => s + seg, 0) * EXHALACION.ciclos

// Palabras que no dicen nada del día por sí solas (se buscan sin tildes)
const VACIAS = new Set(`para pero como porque cuando donde este esta esto estos estas todo toda todos todas mucho mucha muchos
  muchas poco poca algo nada tengo tenia tiene tienen tenemos estoy estaba estuve estado estar hacer hice hizo hecho solo tambien
  entonces luego despues antes sobre entre desde hasta unos unas ellos ellas nosotros ustedes usted siento senti sentia sentir
  creo bien igual otra otro otros otras cosa cosas veces habia hacia pues bueno buena buenos buenas mientras cada mismo misma
  ahora siempre nunca todavia alguien nadie quiero queria puedo pude poder tener sido vamos algun alguna alguno algunos medio
  mejor peor tanto tanta luego aunque dentro fuera casi bastante demasiado sigo seguir sigue dije dijo decir mucho hasta`.split(/\s+/))
const sinTildes = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '')

// Tres palabras del día (HU-14 Esc. 1): las que más se repiten en lo que contaste; si no contaste nada, tus
// emociones y el clima. Si el registro ya trae sus tres palabras (datos de ejemplo), se usan esas.
export function tresPalabras(registros = []) {
  const hechas = registros.findLast?.((r) => Array.isArray(r.tres_palabras) && r.tres_palabras.length)
  if (hechas) return hechas.tres_palabras.slice(0, 3)
  const cuenta = new Map()
  for (const r of registros) {
    for (const m of String(r.transcripcion ?? '').toLowerCase().matchAll(/\p{L}+/gu)) {
      const p = m[0]
      if (p.length < 4 || VACIAS.has(sinTildes(p))) continue
      cuenta.set(p, (cuenta.get(p) ?? 0) + 1)
    }
  }
  // Más repetidas primero; a igual cuenta, en el orden en que las dijiste (Map conserva ese orden)
  const palabras = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p)
  const emociones = registros.flatMap((r) => [].concat(r.emocion_declarada ?? [])).map((e) => String(e).toLowerCase()).filter((e) => e && e !== 'no sé')
  const climas = registros.map((r) => CLIMAS.find((c) => c.id === r.clima)?.etiqueta.toLowerCase()).filter(Boolean)
  return [...new Set([...palabras, ...emociones, ...climas.reverse()])].slice(0, 3)
}

// Frases de cierre: cálidas, sin culpa y sin metas. Una por día, siempre la misma ese día.
export const FRASES_CIERRE = [
  'Lo de hoy ya quedó contado. Mañana es otro cielo.',
  'Hiciste lo que pudiste con lo que tenías. Descansa.',
  'No hace falta resolverlo todo hoy. Suelta un poquito.',
  'Gracias por darte este ratito. Hasta mañana.',
  'El día se va despejando. Tú también puedes soltarlo.',
]
export function fraseDeCierre(fecha = '') {
  const n = [...String(fecha)].reduce((s, c) => s + c.charCodeAt(0), 0)
  return FRASES_CIERRE[n % FRASES_CIERRE.length]
}

// ¿Qué ofrece el inicio? 'retomar' si el ritual de hoy quedó a medias; 'ofrecer' si ya guardaste algo hoy,
// es de noche y aún no lo cerraste (ni lo saltaste); null si no toca. cierre = { fecha, paso } del perfil.
export function ofrecerCierre({ cierre, hoy, hora, guardadoHoy }) {
  if (cierre?.fecha === hoy && PASOS_CIERRE.includes(cierre.paso)) return 'retomar'
  if (cierre?.fecha === hoy) return null // 'hecho': ya cerraste o saltaste el de hoy
  return guardadoHoy && hora >= HORA_CIERRE ? 'ofrecer' : null
}

// Por dónde empieza el ritual: si quedó a medias hoy, en ese paso; si no, desde el principio
export const pasoInicialCierre = (cierre, hoy) => (cierre?.fecha === hoy && PASOS_CIERRE.includes(cierre.paso) ? cierre.paso : 'palabras')
