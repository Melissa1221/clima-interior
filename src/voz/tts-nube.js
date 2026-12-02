// Lectura con voz natural (ElevenLabs vía /api/voz). Solo si la persona aceptó la IA en internet: el texto de la
// reflexión sale del teléfono igual que el relato. Si no hay permiso, red o clave, lee la voz del navegador (ttsWeb).
// El subtítulo sigue al audio: el ritmo de palabras se ajusta a la duración real del mp3 (RF-09, RNF-08).
import { ttsWeb } from './proveedores.js'
import { crearSeguidor } from './subtitulos.js'

const URL_VOZ = import.meta.env?.VITE_VOZ_URL || '/api/voz'

export function vozNubePermitida(almacen = globalThis.localStorage) {
  try { return JSON.parse(almacen?.getItem('clima-interior:perfil'))?.privacidad?.iaEnInternet === true } catch { return false }
}

export function crearTtsNube({ web = ttsWeb, permitida = vozNubePermitida, pedir = fetch, crearAudio = (u) => new Audio(u) } = {}) {
  let actual = null
  const callar = () => { actual?.cancelar(); actual = null; web.callar() }
  return {
    nombre: 'nube',
    disponible: () => web.disponible() || typeof Audio !== 'undefined',
    decir(texto, opciones = {}) {
      callar()
      if (!permitida()) return web.decir(texto, opciones)
      let cancelada = false
      let respaldo = null
      let audio = null
      let seguidor = null
      let url = null
      let terminado = false
      const terminar = () => {
        if (terminado) return
        terminado = true
        seguidor?.terminar()
        if (url) URL.revokeObjectURL(url)
        opciones.alTerminar?.()
      }
      const usarWeb = () => { if (!cancelada && !terminado) respaldo = web.decir(texto, { ...opciones, alTerminar: terminar }) }
      const lectura = {
        cancelar() {
          cancelada = true
          audio?.pause()
          respaldo?.cancelar()
          terminar()
        },
      }
      actual = lectura
      pedir(URL_VOZ, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto }), signal: AbortSignal.timeout(8000) })
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`voz HTTP ${r.status}`))))
        .then((blob) => {
          if (cancelada) return
          url = URL.createObjectURL(blob)
          audio = crearAudio(url)
          audio.onloadedmetadata = () => {
            const palabras = texto.split(/\s+/).filter(Boolean).length
            const ppm = audio.duration > 0 ? Math.max(80, Math.min(260, (palabras / audio.duration) * 60 * 1.15)) : undefined
            seguidor = crearSeguidor(texto, { alPalabra: opciones.alPalabra, ppm })
          }
          audio.onplay = () => { (seguidor ??= crearSeguidor(texto, { alPalabra: opciones.alPalabra })).empezar() }
          audio.onended = terminar
          audio.onerror = () => { if (!audio.currentTime) usarWeb(); else terminar() }
          return audio.play()
        })
        .catch(usarWeb)
      return lectura
    },
    callar,
  }
}

export const ttsNube = crearTtsNube()
