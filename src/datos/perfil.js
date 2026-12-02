// Perfil persistente que se actualiza con el uso (RF-21, RF-22, RF-23). Vive en el dispositivo (localStorage).
// Guarda preferencias, permisos, ritmo, errores y emociones declaradas e inferidas, y anota de dónde
// salió cada cambio que la app hizo por su cuenta.
import { mejorTecnica, TECNICAS } from './refugio.js'
import { TRAMPAS } from './trampas.js'
import { fraseMasSignificativa } from './reflexion.js'
import { TONOS, tonoAprendido } from './paisaje.js'

const CLAVE = 'clima-interior:perfil'

export const PREFERENCIAS = {
  movimientoReducido: false,
  modoPredecible: false,
  modoNeutral: false,
  describirEnVoz: false,
  vibrar: true,
  pistas: true,
  comandosVoz: true,
  tamanoTexto: 'normal', // panel «Aa»: 'normal' | 'grande' | 'mas-grande'
  tema: 'auto', // 'auto' (noche según el sistema o la hora) | 'claro' | 'noche'
  capas: { lluvia: true, viento: true, niebla: true, nubes: true, luz: true },
}

// Cada permiso es independiente y arranca en el valor más protector (S03, S42).
// «Grabar mi voz» también arranca apagado: se enciende con «Activar micrófono» la primera vez que se usa (journey nuevo, P1).
export const PRIVACIDAD = { grabarVoz: false, transcribirEnInternet: false, iaEnInternet: false, climaCompartido: false }

// Qué datos usa la personalización (S40). Apagar una categoría también borra lo aprendido de ella.
export const PERSONALIZACION = { paisaje: true, ritmo: true, elegidas: true, propuestas: false, tono: true, entrada: true, refugio: true, trampas: true }

// Nombres de las categorías que la persona puede olvidar en "Lo que sabe de ti"
export const CATEGORIAS = {
  ritmo: 'Tu ritmo',
  elegidas: 'Emociones que elegiste',
  propuestas: 'Emociones que propuso la IA',
  tono: 'Cómo te habla el asistente',
  entrada: 'Si prefieres hablar o escribir',
  refugio: 'Técnicas que te ayudan',
  trampas: 'Trampas de pensamiento',
}

const FALLOS_MIC_PARA_TEXTO = 2
const PEDIDOS_PARA_CORTO = 3
const DESCARTES_PARA_SILENCIAR = 2

const INICIAL = {
  registros: [],
  // Cada uso del Refugio: { fecha, tecnica, antes, despues, segundos }. Sin texto de lo que se dijo.
  refugios: [],
  // Trampas que la persona reconoció con «Sí, puede ser»: { fecha, tipo }. Nunca la frase. Solo en el teléfono.
  trampasConfirmadas: [],
  refugioSaltado: null, // fecha en que dijo «Ahora no» a la oferta: ese día no se vuelve a ofrecer (HU-30 Esc. 2)
  cierre: null, // ritual de cierre del día (RF-30): { fecha, paso } con paso 'palabras' | 'exhalar' | 'fin' | 'hecho'
  preferencias: PREFERENCIAS,
  privacidad: PRIVACIDAD,
  personalizacion: PERSONALIZACION,
  ritmo: { horaHabitual: null, segundosCheckin: null },
  primerUso: { completo: false, edad: null },
  // Preguntas y tarjetas que se muestran una sola vez, justo cuando hacen falta (journey nuevo)
  avisos: { ia: false, accesibilidad: false, instalar: false },
  // Lo que la app aprende del uso y lo que decidió por su cuenta a partir de eso
  aprendizaje: { emociones: {}, propuestasIA: 0, aceptadasIA: 0, fallosMic: 0, pedidosCorto: 0, trampas: {} },
  aprendido: { frasesCortas: false, entrada: 'voz', tecnicaFavorita: null, trampasSilenciadas: [], paisajeLiviano: false, paisaje: null },
  cambios: [],
}

const GRUPOS = ['preferencias', 'privacidad', 'personalizacion', 'ritmo', 'primerUso', 'avisos', 'aprendizaje', 'aprendido']

// Mezcla un nivel de profundidad: si se agrega un ajuste nuevo, los perfiles guardados lo reciben
function combinar(base, guardado) {
  const g = guardado && typeof guardado === 'object' ? guardado : {}
  const salida = { ...base, ...g }
  for (const clave of GRUPOS) salida[clave] = { ...base[clave], ...(g[clave] ?? {}) }
  salida.preferencias.capas = { ...base.preferencias.capas, ...(g.preferencias?.capas ?? {}) }
  salida.aprendizaje.emociones = { ...(g.aprendizaje?.emociones ?? {}) }
  salida.aprendizaje.trampas = { ...(g.aprendizaje?.trampas ?? {}) }
  if (!Array.isArray(salida.aprendido.trampasSilenciadas)) salida.aprendido.trampasSilenciadas = []
  if (!Array.isArray(salida.refugios)) salida.refugios = []
  if (!Array.isArray(salida.trampasConfirmadas)) salida.trampasConfirmadas = []
  if (!Array.isArray(salida.registros)) salida.registros = []
  if (!Array.isArray(salida.cambios)) salida.cambios = []
  return salida
}

export function perfilInicial() {
  return combinar(INICIAL, null)
}

export function leerPerfil() {
  try {
    return combinar(INICIAL, JSON.parse(localStorage.getItem(CLAVE)))
  } catch {
    return combinar(INICIAL, null)
  }
}

function persistir(perfil) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(perfil))
  } catch {
    // sin almacenamiento (modo privado) la app sigue, solo que no recuerda
  }
  return perfil
}

const anotar = (perfil, que, fuente) =>
  [...perfil.cambios, { fecha: new Date().toISOString(), que, fuente }].slice(-20)

function moda(valores) {
  const cuenta = {}
  for (const v of valores) cuenta[v] = (cuenta[v] || 0) + 1
  return Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

// Cada check-in actualiza el ritmo y lo aprendido, solo en las categorías activas
export function guardarRegistro(perfil, registro, { segundos } = {}) {
  const activas = perfil.personalizacion
  const nuevo = activas.propuestas ? registro : { ...registro, emocion_inferida: null }
  const registros = [...perfil.registros, nuevo]

  let ritmo = perfil.ritmo
  if (activas.ritmo) {
    if (Number.isFinite(segundos)) registros[registros.length - 1] = { ...nuevo, segundos }
    const duraciones = registros.map((r) => r.segundos).filter(Number.isFinite)
    ritmo = {
      horaHabitual: moda(registros.map((r) => r.hora?.slice(0, 2)).filter(Boolean)),
      segundosCheckin: duraciones.length ? Math.round(duraciones.reduce((a, b) => a + b, 0) / duraciones.length) : null,
    }
  }

  const aprendizaje = { ...perfil.aprendizaje, emociones: { ...perfil.aprendizaje.emociones } }
  const declaradas = [].concat(registro.emocion_declarada ?? [])
  if (activas.elegidas) {
    for (const e of declaradas) aprendizaje.emociones[e] = (aprendizaje.emociones[e] || 0) + 1
  }
  if (activas.propuestas && registro.emocion_inferida?.length) {
    aprendizaje.propuestasIA += 1
    if (declaradas.some((e) => registro.emocion_inferida.includes(e))) aprendizaje.aceptadasIA += 1
  }
  // RF-22: la paleta del paisaje sigue a los cielos que más registras, y se anota de dónde salió el cambio
  let { aprendido, cambios } = perfil
  if (activas.paisaje) {
    const t = tonoAprendido(registros)
    const tono = t?.tono ?? null
    if (tono !== (aprendido.paisaje ?? null)) {
      aprendido = { ...aprendido, paisaje: tono }
      cambios = tono
        ? anotar(perfil, `Tu paisaje se volvió ${TONOS[tono].nombre}`, t.fuente)
        : anotar(perfil, 'Tu paisaje volvió a sus colores de siempre', 'Ningún cielo se repite en tus últimos días')
    }
  }
  return persistir({ ...perfil, registros, ritmo, aprendizaje, aprendido, cambios })
}

export function guardarPreferencias(perfil, preferencias) {
  return persistir({ ...perfil, preferencias: { ...perfil.preferencias, ...preferencias } })
}

// Cambia un grupo de ajustes ('privacidad', 'personalizacion', 'primerUso', 'avisos') sin tocar los demás
export function guardarAjustes(perfil, grupo, cambios) {
  return persistir({ ...perfil, [grupo]: { ...perfil[grupo], ...cambios } })
}

export function alternarCapa(perfil, capa) {
  const capas = { ...perfil.preferencias.capas, [capa]: !perfil.preferencias.capas[capa] }
  return guardarPreferencias(perfil, { capas })
}

// Si el micrófono falla seguido, la app empieza ofreciendo escribir (preferencia aprendida)
export function registrarFalloMic(perfil) {
  const fallosMic = perfil.aprendizaje.fallosMic + 1
  let { aprendido, cambios } = perfil
  if (perfil.personalizacion.entrada && fallosMic >= FALLOS_MIC_PARA_TEXTO && aprendido.entrada === 'voz') {
    aprendido = { ...aprendido, entrada: 'texto' }
    cambios = anotar(perfil, 'Ahora empiezas escribiendo', `El micrófono falló ${fallosMic} veces`)
  }
  return persistir({ ...perfil, aprendido, cambios, aprendizaje: { ...perfil.aprendizaje, fallosMic } })
}

// HU-08 Esc. 1: tras tres pedidos de "más corto", las reflexiones pasan a una sola frase
export function pedirMasCorto(perfil) {
  const pedidosCorto = perfil.aprendizaje.pedidosCorto + 1
  let { aprendido, cambios } = perfil
  if (perfil.personalizacion.tono && pedidosCorto >= PEDIDOS_PARA_CORTO && !aprendido.frasesCortas) {
    aprendido = { ...aprendido, frasesCortas: true }
    cambios = anotar(perfil, 'Reflexiones de una sola frase', `Pediste "más corto" ${pedidosCorto} veces`)
  }
  return persistir({ ...perfil, aprendido, cambios, aprendizaje: { ...perfil.aprendizaje, pedidosCorto } })
}

// RNF-17: el paisaje bajó de 30 FPS durante 3 s. Desde ahora se dibuja liviano en este teléfono, y se anota por qué.
export function registrarPaisajeLiviano(perfil, fps) {
  if (perfil.aprendido.paisajeLiviano) return perfil
  const cambios = anotar(perfil, 'Paisaje liviano: menos capas y sin animaciones', `El paisaje iba a ${fps} cuadros por segundo en este teléfono`)
  return persistir({ ...perfil, aprendido: { ...perfil.aprendido, paisajeLiviano: true }, cambios })
}

// Borra lo aprendido de una categoría, sin tocar los registros del diario
export function restablecer(perfil, categoria) {
  const base = perfilInicial()
  const p = { ...perfil, aprendizaje: { ...perfil.aprendizaje }, aprendido: { ...perfil.aprendido } }
  if (categoria === 'ritmo') p.ritmo = base.ritmo
  if (categoria === 'elegidas') p.aprendizaje.emociones = {}
  if (categoria === 'propuestas') {
    p.aprendizaje.propuestasIA = 0
    p.aprendizaje.aceptadasIA = 0
    p.registros = p.registros.map((r) => ({ ...r, emocion_inferida: null }))
  }
  if (categoria === 'entrada') {
    p.aprendizaje.fallosMic = 0
    p.aprendido.entrada = base.aprendido.entrada
  }
  if (categoria === 'tono') {
    p.aprendizaje.pedidosCorto = 0
    p.aprendido.frasesCortas = false
  }
  if (categoria === 'refugio') {
    p.refugios = []
    p.aprendido.tecnicaFavorita = null
  }
  if (categoria === 'trampas') {
    p.aprendizaje.trampas = {}
    p.aprendido.trampasSilenciadas = []
    p.trampasConfirmadas = []
  }
  p.cambios = anotar(perfil, `Se borró: ${CATEGORIAS[categoria] ?? categoria}`, 'Lo pediste tú')
  return persistir(p)
}

// Apagar una categoría también borra lo que ya se había aprendido de ella (HU-09 Esc. 1)
export function cambiarCategoria(perfil, categoria, activa) {
  let p = activa || !CATEGORIAS[categoria] ? perfil : restablecer(perfil, categoria)
  // «Preferencias del paisaje» apagada: el paisaje vuelve a sus colores y se olvida el tono aprendido
  if (categoria === 'paisaje' && !activa) p = { ...p, aprendido: { ...p.aprendido, paisaje: null } }
  const nombre = CATEGORIAS[categoria] ?? 'Preferencias del paisaje'
  const cambios = anotar(p, `${activa ? 'Activaste' : 'Apagaste'}: ${nombre}`, 'Lo cambiaste tú')
  return persistir({ ...p, personalizacion: { ...p.personalizacion, [categoria]: activa }, cambios })
}

// Las emociones que la persona elige más, para ofrecerlas aunque la IA no las proponga
export function emocionesFavoritas(perfil, n = 3) {
  if (!perfil.personalizacion.elegidas) return []
  return Object.entries(perfil.aprendizaje.emociones)
    .filter(([, veces]) => veces >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([nombre]) => nombre)
}

// El tono del paisaje que se dibuja: solo si «Preferencias del paisaje» está activa (RF-22)
export const tonoDelPaisaje = (perfil) => (perfil.personalizacion.paisaje ? perfil.aprendido.paisaje ?? null : null)

const frasesCortas = (perfil) => perfil.personalizacion.tono && perfil.aprendido.frasesCortas

// Aplica lo aprendido a la respuesta de la IA: suma tus palabras de siempre y acorta si lo pediste.
// La IA sigue proponiendo; la persona decide.
// Se muestran hasta 4 nubes: tus palabras de siempre (máx. 2) desplazan a las propuestas menos probables.
export function personalizarPropuesta(perfil, propuesta, relato = '') {
  const tuyas = emocionesFavoritas(perfil).filter((n) => !propuesta.emociones.some((e) => e.nombre === n)).slice(0, 2)
  const emociones = [...propuesta.emociones.slice(0, 4 - tuyas.length), ...tuyas.map((nombre) => ({ nombre, confianza: 0, tuya: true }))]
  let reflexion = propuesta.reflexion
  if (frasesCortas(perfil)) reflexion = fraseMasSignificativa(reflexion, relato)
  return { ...propuesta, emociones, reflexion }
}

// Lo que el proveedor de IA puede saber del perfil: solo el largo pedido, nunca el diario.
// respiroHoy (sí/no) lo usan solo las reglas locales; el prompt no lo incluye.
export function contextoParaLLM(perfil, hoy = new Date().toLocaleDateString('en-CA')) {
  return { frasesCortas: frasesCortas(perfil), respiroHoy: perfil.refugios.some((r) => r.fecha === hoy) }
}

// La entrada con la que conviene empezar, según lo aprendido
export const empiezaEscribiendo = (perfil) => perfil.personalizacion.entrada && perfil.aprendido.entrada === 'texto'

// Saludo que reconoce el ritmo de la persona, sin rachas ni reproches (RF-43)
// B7: no se infiere el ritmo con pocos datos. Hacen falta 3 registros o más y que la hora habitual se repita.
export const MIN_REGISTROS_RITMO = 3
export function ritmoConocido(perfil) {
  const { horaHabitual } = perfil.ritmo
  if (!horaHabitual || perfil.registros.length < MIN_REGISTROS_RITMO) return false
  return perfil.registros.filter((r) => r.hora?.slice(0, 2) === horaHabitual).length >= 2
}

export function notaDeRitmo(perfil, ahora = new Date()) {
  if (!perfil.personalizacion.ritmo || !ritmoConocido(perfil)) return null
  return String(ahora.getHours()).padStart(2, '0') === perfil.ritmo.horaHabitual
    ? 'Llegas a tu hora de siempre.'
    : null
}

// Refugio (RF-42): guarda antes/después y, si la categoría está activa, aprende qué técnica despeja más tu cielo.
// No hay rachas ni metas: solo se ofrece primero lo que te sirvió, y se anota por qué (RF-23, RNF-32).
export function guardarRefugio(perfil, refugio) {
  const refugios = [...perfil.refugios, refugio]
  let { aprendido, cambios } = perfil
  if (perfil.personalizacion.refugio) {
    const mejor = mejorTecnica(refugios)
    if (mejor && mejor.tecnica !== aprendido.tecnicaFavorita) {
      aprendido = { ...aprendido, tecnicaFavorita: mejor.tecnica }
      cambios = anotar(perfil, `Te ofrecemos primero «${TECNICAS[mejor.tecnica].titulo}»`,
        `Fue la que más despejó tu cielo en ${mejor.veces} refugios`)
    }
  }
  return persistir({ ...perfil, refugios, aprendido, cambios })
}

export const tecnicaFavorita = (perfil) => (perfil.personalizacion.refugio ? perfil.aprendido.tecnicaFavorita : null)

// «Ahora no» a la oferta del Refugio: ese día no se vuelve a ofrecer
export const saltarOfertaRefugio = (perfil, fecha) => persistir({ ...perfil, refugioSaltado: fecha })

// Ritual de cierre (RF-30): se guarda solo en qué paso va, para retomarlo si se cerró la app a medias (HU-14 Esc. 2)
export const guardarCierre = (perfil, cierre) => persistir({ ...perfil, cierre })

// La persona responde a la tarjeta de trampa. Si dice «No es así» varias veces a un mismo tipo, la app deja de
// preguntarlo (y lo anota). Un «Sí, puede ser» guarda la fecha y el tipo (nunca la frase) para «Tus trampas
// frecuentes». Con la categoría apagada no se guarda nada.
const MAX_CONFIRMADAS = 200
export function registrarTrampa(perfil, tipo, respuesta, fecha = new Date().toLocaleDateString('en-CA')) {
  if (!perfil.personalizacion.trampas || !TRAMPAS[tipo]) return perfil
  const previo = perfil.aprendizaje.trampas[tipo] ?? { si: 0, no: 0 }
  const cuenta = { ...previo, [respuesta === 'si' ? 'si' : 'no']: previo[respuesta === 'si' ? 'si' : 'no'] + 1 }
  const aprendizaje = { ...perfil.aprendizaje, trampas: { ...perfil.aprendizaje.trampas, [tipo]: cuenta } }
  let { aprendido, cambios } = perfil
  if (cuenta.no >= DESCARTES_PARA_SILENCIAR && cuenta.no > cuenta.si && !aprendido.trampasSilenciadas.includes(tipo)) {
    aprendido = { ...aprendido, trampasSilenciadas: [...aprendido.trampasSilenciadas, tipo] }
    cambios = anotar(perfil, `Ya no te preguntamos por «${TRAMPAS[tipo].nombre.toLowerCase()}»`, `Dijiste «No es así» ${cuenta.no} veces`)
  }
  const trampasConfirmadas = respuesta === 'si'
    ? [...perfil.trampasConfirmadas, { fecha, tipo }].slice(-MAX_CONFIRMADAS)
    : perfil.trampasConfirmadas
  return persistir({ ...perfil, aprendizaje, aprendido, cambios, trampasConfirmadas })
}

// Tus trampas frecuentes: cuántas veces reconociste cada tipo en los últimos 30 días (hoy incluido), de más a
// menos. Sin juicio ni metas: solo para que la reconozcas cuando vuelva. Sin datos, lista vacía.
export function trampasFrecuentes(confirmadas = [], hoy = new Date()) {
  const desde = new Date(hoy)
  desde.setDate(desde.getDate() - 29)
  const limite = desde.toLocaleDateString('en-CA')
  const cuenta = {}
  for (const { fecha, tipo } of confirmadas) {
    if (TRAMPAS[tipo] && fecha >= limite) cuenta[tipo] = (cuenta[tipo] ?? 0) + 1
  }
  const orden = Object.keys(TRAMPAS)
  return Object.entries(cuenta)
    .sort((a, b) => b[1] - a[1] || orden.indexOf(a[0]) - orden.indexOf(b[0]))
    .map(([tipo, veces]) => ({ tipo, veces }))
}

export const trampasSilenciadas = (perfil) => (perfil.personalizacion.trampas ? perfil.aprendido.trampasSilenciadas : [])

// Borra todo lo que la app guardó en el dispositivo: perfil, registros, respiros, tarea y caché (S45, RF-29).
// No hay copias en un servidor: nada del diario sale del teléfono.
export async function borrarTodo() {
  const claves = []
  for (let i = 0; i < localStorage.length; i++) claves.push(localStorage.key(i))
  claves.filter((k) => k?.startsWith('clima-interior:')).forEach((k) => localStorage.removeItem(k))
  try {
    if (typeof caches !== 'undefined') await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
  } catch {
    // sin Cache API: no hay nada más que borrar
  }
  return combinar(INICIAL, null)
}
