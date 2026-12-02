// Punto único de entrada de la voz (RF-18). La interfaz usa solo estas funciones; el proveedor se elige
// con VITE_STT_PROVIDER y VITE_TTS_PROVIDER ('web' por defecto, o 'simulado'), igual que el LLM en src/llm.
import { STT, TTS } from './proveedores.js'; import { ttsNube } from './tts-nube.js'; import { sttNube } from './stt-nube.js'

export const sttActivo = (env = import.meta.env) => STT[env?.VITE_STT_PROVIDER] ?? sttNube
export const ttsActivo = (env = import.meta.env) => TTS[env?.VITE_TTS_PROVIDER] ?? ttsNube

// Voz a texto (RF-05). Si no hay dictado o el micrófono está bloqueado, la interfaz ofrece escribir (RF-08, RF-10).
export const sttDisponible = () => sttActivo().disponible()
export const transcripcionLocalDisponible = () => sttActivo().local()
export const crearGrabacion = (opciones) => sttActivo().crearGrabacion(opciones)

// Texto a voz (RF-03, RF-09). Siempre va acompañado del texto visible en pantalla: si no está a la vista,
// <Subtitulo> lo muestra (RNF-08), también cuando el navegador no tiene voz.
export const EVENTO_DECIR = 'clima-interior:decir'
export function decir(texto, opciones) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENTO_DECIR, { detail: texto }))
  return ttsActivo().decir(texto, opciones)
}
export const callar = () => ttsActivo().callar()
