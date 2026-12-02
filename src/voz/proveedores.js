// Proveedores de voz (RF-18). Cada uno cumple el contrato de contrato.js.
// - web: Web Speech API del navegador (dictado y lectura en voz alta reales).
// - simulado: sin micrófono ni audio. El dictado «escucha» un texto fijo y la lectura avanza el subtítulo sin sonido.
//   Sirve para demos sin micrófono, navegadores sin Web Speech y pruebas.
import { confianzaMedia } from './confianza.js'
import { crearSeguidor, horario } from './subtitulos.js'; import { aplicarVoz } from './eleccion-voz.js'

const ventana = () => (typeof window === 'undefined' ? {} : window)
const Reconocimiento = (w) => w.SpeechRecognition || w.webkitSpeechRecognition

// ---------- STT ----------

export const sttWeb = {
  nombre: 'web',
  enInternet: null, // depende del navegador: si no puede transcribir en el dispositivo, el audio va a internet
  disponible(w = ventana()) {
    return 'SpeechRecognition' in w || 'webkitSpeechRecognition' in w
  },
  // ¿Puede el navegador transcribir sin mandar el audio a internet? (Chrome reciente: processLocally)
  local(w = ventana()) {
    const SR = Reconocimiento(w)
    return Boolean(SR) && 'processLocally' in SR.prototype
  },
  // `local: true` pide transcribir en el dispositivo; el permiso «Transcribir en internet» lo apaga
  crearGrabacion({ alTexto, alError, alTerminar, local = false }, w = ventana()) {
    const SR = Reconocimiento(w)
    const rec = new SR()
    if (local && 'processLocally' in rec) rec.processLocally = true
    rec.lang = 'es-PE'
    rec.continuous = true
    rec.interimResults = true
    let texto = ''
    rec.onresult = (e) => {
      texto = Array.from(e.results).map((r) => r[0].transcript).join(' ')
      // RF-07: la confianza de los resultados finales decide si el texto se revisa antes de seguir
      alTexto(texto, confianzaMedia(e.results))
    }
    rec.onerror = (e) => alError(e.error)
    rec.onend = () => alTerminar(texto)
    return rec
  },
}

// Texto que «dicta» el proveedor simulado: VITE_STT_TEXTO o una frase de ejemplo
export const TEXTO_SIMULADO = 'Hoy tuve clase temprano y el tráfico me quitó energía, pero en la tarde estuve más tranquila.'

export function crearSttSimulado({ texto = TEXTO_SIMULADO, demora = 300 } = {}) {
  return {
    nombre: 'simulado',
    enInternet: false,
    disponible: () => true,
    local: () => true,
    crearGrabacion({ alTexto, alTerminar }) {
      let reloj = null
      let dicho = ''
      let activa = false
      const fin = () => { clearTimeout(reloj); if (activa) { activa = false; alTerminar(dicho) } }
      return {
        start() {
          activa = true
          reloj = setTimeout(() => { dicho = texto; if (texto) alTexto(texto, null) }, demora)
        },
        stop: () => setTimeout(fin, 0),
        abort() { clearTimeout(reloj); activa = false },
      }
    },
  }
}

export const sttSimulado = crearSttSimulado({ texto: import.meta.env?.VITE_STT_TEXTO || TEXTO_SIMULADO })

// ---------- TTS ----------

export const ttsWeb = {
  nombre: 'web',
  disponible(w = ventana()) {
    return 'speechSynthesis' in w && typeof w.SpeechSynthesisUtterance === 'function'
  },
  // Lee en voz alta y avisa qué palabra suena. Con onboundary sigue al motor; sin él, estima por tiempo (RF-09).
  decir(texto, { alPalabra, alTerminar } = {}, w = ventana()) {
    if (!ttsWeb.disponible(w)) {
      alTerminar?.()
      return { cancelar() {} }
    }
    const seguidor = crearSeguidor(texto, { alPalabra })
    const u = new w.SpeechSynthesisUtterance(texto)
    aplicarVoz(u, w)
    let terminado = false
    const terminar = () => {
      if (terminado) return
      terminado = true
      seguidor.terminar()
      alTerminar?.()
    }
    u.onstart = () => seguidor.empezar()
    u.onboundary = (e) => { if (!e.name || e.name === 'word') seguidor.limite(e.charIndex) }
    u.onend = terminar
    u.onerror = terminar
    w.speechSynthesis.cancel()
    w.speechSynthesis.speak(u)
    return { cancelar() { terminar(); w.speechSynthesis.cancel() } }
  },
  callar(w = ventana()) {
    if ('speechSynthesis' in w) w.speechSynthesis.cancel()
  },
}

// Sin audio: el subtítulo avanza al ritmo estimado de lectura y termina solo
export function crearTtsSimulado({ ppm } = {}) {
  let actual = null
  return {
    nombre: 'simulado',
    disponible: () => true,
    decir(texto, { alPalabra, alTerminar } = {}) {
      actual?.cancelar()
      const seguidor = crearSeguidor(texto, { alPalabra, ppm })
      let fin = null
      let terminada = false
      const lectura = {
        cancelar() {
          if (terminada) return
          terminada = true
          clearTimeout(fin)
          if (actual === lectura) actual = null
          seguidor.terminar()
          alTerminar?.()
        },
      }
      actual = lectura
      seguidor.empezar()
      fin = setTimeout(() => lectura.cancelar(), horario(seguidor.palabras, { ppm }).total)
      return lectura
    },
    callar() { actual?.cancelar() },
  }
}

export const ttsSimulado = crearTtsSimulado()

export const STT = { web: sttWeb, simulado: sttSimulado }
export const TTS = { web: ttsWeb, simulado: ttsSimulado }
