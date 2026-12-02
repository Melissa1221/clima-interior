// Esquema de los mensajes de una sala de clima compartido (RF-26, RF-27, RNF-13, RNF-14).
// Lo usan el navegador y el servidor: un mensaje solo lleva un tipo de una lista cerrada y números.
// Nunca viaja texto libre, audio, nombres ni emociones.

export const CLIMAS = ['soleado', 'nublado', 'lluvia', 'tormenta', 'niebla']
// Valencia aproximada de cada clima, de -1 (pesado) a 1 (ligero), para el clima colectivo (RF-28)
export const VALENCIA = { soleado: 0.7, nublado: 0.1, niebla: -0.2, lluvia: -0.4, tormenta: -0.8 }
export const HORAS_DE_VIDA = 24

// Motivos para reportar a alguien (RF-29). Lista cerrada: por la red viaja solo el índice, nunca texto libre
export const MOTIVOS = ['Me incomoda', 'Parece spam o un bot', 'No sé quién es', 'Otro motivo']

// Qué campos numéricos lleva cada tipo (además de "tipo", "de" y la secuencia opcional "s")
const CAMPOS = {
  hola: ['creador'],
  clima: ['c', 'v'],
  retirar: [],
  adios: [],
  expulsar: ['a'],
  cerrar: [],
  reportar: ['a', 'r'],
  // Solo lo genera el relé para la creadora: a quién reportaron, el último motivo y cuántas personas distintas.
  // No lleva "de": quien reporta queda anónimo
  reporte: ['a', 'r', 'n'],
}
const SIN_AUTOR = new Set(['reporte'])

const esId = (n) => Number.isInteger(n) && n > 0 && n < 2 ** 32
const esMotivo = (r) => Number.isInteger(r) && r >= 0 && r < MOTIVOS.length

export function validarMensaje(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return false
  const campos = CAMPOS[m.tipo]
  if (!campos) return false
  const obligatorias = [SIN_AUTOR.has(m.tipo) ? [] : ['de'], campos].flat()
  const claves = Object.keys(m)
  if (!claves.every((k) => k === 'tipo' || k === 's' || obligatorias.includes(k))) return false
  if (!obligatorias.every((k) => claves.includes(k))) return false
  // "s": número de secuencia por emisor; con "de" identifica cada mensaje para descartar duplicados (RNF-21)
  if ('s' in m && !esId(m.s)) return false
  if (!SIN_AUTOR.has(m.tipo) && !esId(m.de)) return false
  if (m.tipo === 'hola') return m.creador === 0 || m.creador === 1
  if (m.tipo === 'clima') return Number.isInteger(m.c) && m.c >= 0 && m.c < CLIMAS.length
    && typeof m.v === 'number' && m.v >= -1 && m.v <= 1
  if (m.tipo === 'expulsar') return esId(m.a)
  if (m.tipo === 'reportar') return esId(m.a) && m.a !== m.de && esMotivo(m.r)
  if (m.tipo === 'reporte') return esId(m.a) && esMotivo(m.r) && Number.isInteger(m.n) && m.n > 0 && m.n <= 100
  return true
}

// Código de 8 caracteres (40 bits) en base32 Crockford, sin I/L/O/U para que no se confunda al dictarlo:
// «K7QF-29XM». Se dicta o se copia en un toque; como la sala dura 24 h y el relé limita las conexiones,
// 2^40 combinaciones bastan para que no se adivine (antes eran 26 caracteres, imposibles de dictar).
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const LARGO_CODIGO = 8
export function generarCodigo() {
  const bytes = crypto.getRandomValues(new Uint8Array(LARGO_CODIGO))
  const codigo = [...bytes].map((b) => ALFABETO[b & 31]).join('')
  return `${codigo.slice(0, 4)}-${codigo.slice(4)}`
}

export const normalizarCodigo = (c) => String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, '').match(/.{1,4}/g)?.join('-') ?? ''
export const codigoValido = (c) => /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/.test(c)

export const nuevoId = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1

// Seudónimo efímero derivado del id: cambia en cada sesión y no dice nada de la persona
export const seudonimo = (id) => `Nube ${(id % 900) + 100}`

export function mensajeDeClima(de, clima) {
  return { tipo: 'clima', de, c: CLIMAS.indexOf(clima), v: VALENCIA[clima] }
}

// Clima colectivo: el clima cuya valencia está más cerca del promedio de la sala (RF-28)
export function climaColectivo(climas) {
  if (!climas.length) return null
  const promedio = climas.reduce((s, c) => s + VALENCIA[c], 0) / climas.length
  const clima = CLIMAS.reduce((mejor, c) =>
    Math.abs(VALENCIA[c] - promedio) < Math.abs(VALENCIA[mejor] - promedio) ? c : mejor)
  const cuenta = Object.fromEntries(CLIMAS.map((c) => [c, climas.filter((x) => x === c).length]))
  return { clima, valencia: Math.round(promedio * 100) / 100, cuenta }
}
