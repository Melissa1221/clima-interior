// Punto único de entrada de la voz (RF-18). La interfaz usa solo estas funciones; el proveedor se elige
// con VITE_STT_PROVIDER y VITE_TTS_PROVIDER ('web' por defecto, o 'simulado'), igual que el LLM en src/llm.
import { STT, TTS } from './proveedores.js'

export const sttActivo = (env = import.meta.env) => STT[env?.VITE_STT_PROVIDER] ?? STT.web
export const ttsActivo = (env = import.meta.env) => TTS[env?.VITE_TTS_PROVIDER] ?? TTS.web

// Voz a texto (RF-05). Si no hay dictado o el micrófono está bloqueado, la interfaz ofrece escribir (RF-08, RF-10).
export const sttDisponible = () => sttActivo().disponible()
export const transcripcionLocalDisponible = () => sttActivo().local()
export const crearGrabacion = (opciones) => sttActivo().crearGrabacion(opciones)

// Texto a voz (RF-03, RF-09). Siempre va acompañado del texto visible en pantalla.
export const decir = (texto, opciones) => ttsActivo().decir(texto, opciones)
export const callar = () => ttsActivo().callar()
