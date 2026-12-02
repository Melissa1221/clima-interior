// Contrato común de los proveedores de voz (RF-18, HU-25). La interfaz solo conoce este contrato;
// cambiar de proveedor es cambiar VITE_STT_PROVIDER o VITE_TTS_PROVIDER, como VITE_LLM_PROVIDER en src/llm.
//
// STT (voz a texto):
//   nombre: string
//   disponible() -> boolean            ¿se puede dictar en este navegador?
//   local() -> boolean                 ¿puede transcribir sin mandar el audio a internet?
//   crearGrabacion({ alTexto(texto, confianza), alError(codigo), alTerminar(texto), local }) -> { start(), stop(), abort() }
//     - confianza: 0 a 1 o null si no se sabe (RF-07)
//     - codigo de error: 'not-allowed', 'service-not-allowed', 'no-speech', 'audio-capture', …
//
// TTS (texto a voz):
//   nombre: string
//   disponible() -> boolean
//   decir(texto, { alPalabra(indice), alTerminar() }) -> { cancelar() }
//     - alPalabra: índice de la palabra que se está leyendo (ver palabrasDe en subtitulos.js), para el subtítulo (RF-09)
//     - siempre llama a alTerminar, también si el motor falla: el texto sigue escrito en pantalla (HU-17 Esc. 3)
//   callar() -> void

export const METODOS_STT = ['disponible', 'local', 'crearGrabacion']
export const METODOS_TTS = ['disponible', 'decir', 'callar']

const cumple = (p, metodos) => Boolean(p) && typeof p.nombre === 'string' && metodos.every((m) => typeof p[m] === 'function')

export const validarSTT = (p) => cumple(p, METODOS_STT)
export const validarTTS = (p) => cumple(p, METODOS_TTS)

// Una grabación válida tiene los tres controles que usa la interfaz
export const validarGrabacion = (g) => Boolean(g) && ['start', 'stop', 'abort'].every((m) => typeof g[m] === 'function')
