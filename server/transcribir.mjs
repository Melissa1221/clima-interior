// Proxy /api/transcribir: audio -> texto con Whisper en Groq. Respaldo del dictado cuando el del navegador
// no llega a su servicio (error 'network') o no existe (Safari/Firefox). La clave vive en el servidor (RF-18, RNF-16).
// Nunca guarda ni registra el audio ni el texto.
import { dentroDelLimite } from './reflexion.mjs'

export const MAX_BYTES_AUDIO = 4 * 1024 * 1024
const ESPERA_MS = 15000

async function whisper(audio, tipo, env) {
  const forma = new FormData()
  const ext = /mp4|aac|m4a/.test(tipo) ? 'm4a' : /ogg/.test(tipo) ? 'ogg' : 'webm'
  forma.append('file', new Blob([audio], { type: tipo || 'audio/webm' }), `voz.${ext}`)
  forma.append('model', env.GROQ_MODELO_VOZ || 'whisper-large-v3-turbo')
  forma.append('language', 'es')
  forma.append('response_format', 'json')
  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` }, body: forma, signal: AbortSignal.timeout(ESPERA_MS),
  })
  if (!res.ok) throw new Error(`groq HTTP ${res.status}`)
  return { texto: String((await res.json()).text ?? '').trim() }
}

export async function responderTranscripcion({ metodo, audio, tipo, ip = 'local', origen, host }, env = process.env, transcribir = whisper) {
  if (metodo !== 'POST') return { estado: 405, cuerpo: { error: 'solo POST' } }
  if (origen && host && new URL(origen).host !== host) return { estado: 403, cuerpo: { error: 'origen no permitido' } }
  if (!dentroDelLimite(ip)) return { estado: 429, cuerpo: { error: 'demasiadas solicitudes, espera un minuto' } }
  if (!audio?.length || audio.length > MAX_BYTES_AUDIO) return { estado: 400, cuerpo: { error: 'audio vacío o muy largo' } }
  if (!env.GROQ_API_KEY) return { estado: 503, cuerpo: { error: 'transcripción no configurada en el servidor' } }
  try {
    return { estado: 200, cuerpo: await transcribir(audio, tipo, env) }
  } catch (err) {
    console.warn('transcribir:', /^groq HTTP \d{3}$/.test(err.message) ? err.message : err.name)
    return { estado: 502, cuerpo: { error: 'no se pudo transcribir' } }
  }
}
