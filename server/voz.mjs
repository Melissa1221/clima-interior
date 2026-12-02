// Proxy /api/voz: convierte la reflexión en audio con ElevenLabs. La clave vive en el servidor (RF-18, RNF-16).
// Solo lee textos cortos (una reflexión), del mismo origen y con límite por IP; nunca guarda ni registra el texto.
import { dentroDelLimite } from './reflexion.mjs'

export const MAX_CARACTERES_VOZ = 400
const ESPERA_MS = 8000
// Voz por defecto: multilingüe y cálida; se cambia con ELEVENLABS_VOZ sin tocar código
export const VOZ_POR_DEFECTO = 'cgSgspJ2msm6clMCkdW9' // Jessica: cálida y cercana

async function elevenlabs(texto, env) {
  const voz = env.ELEVENLABS_VOZ || VOZ_POR_DEFECTO
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voz}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'xi-api-key': env.ELEVENLABS_API_KEY, Accept: 'audio/mpeg' },
    body: JSON.stringify({
      text: texto,
      model_id: env.ELEVENLABS_MODELO || 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.2, speed: 0.95 },
    }),
    signal: AbortSignal.timeout(ESPERA_MS),
  })
  if (!res.ok) throw new Error(`elevenlabs HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

// Responde { estado, cuerpo, tipo }. Lo usan la función de Vercel y el modo dev de Vite.
export async function responderVoz({ metodo, cuerpo, ip = 'local', origen, host }, env = process.env, sintetizar = elevenlabs) {
  if (metodo !== 'POST') return { estado: 405, cuerpo: { error: 'solo POST' } }
  if (origen && host && new URL(origen).host !== host) return { estado: 403, cuerpo: { error: 'origen no permitido' } }
  if (!dentroDelLimite(ip)) return { estado: 429, cuerpo: { error: 'demasiadas solicitudes, espera un minuto' } }
  const texto = typeof cuerpo?.texto === 'string' ? cuerpo.texto.trim() : ''
  if (!texto || texto.length > MAX_CARACTERES_VOZ) return { estado: 400, cuerpo: { error: 'texto vacío o muy largo' } }
  if (!env.ELEVENLABS_API_KEY) return { estado: 503, cuerpo: { error: 'voz no configurada en el servidor' } }
  try {
    return { estado: 200, cuerpo: await sintetizar(texto, env), tipo: 'audio/mpeg' }
  } catch (err) {
    console.warn('voz:', /^elevenlabs HTTP \d{3}$/.test(err.message) ? err.message : err.name)
    return { estado: 502, cuerpo: { error: 'la voz no respondió' } }
  }
}
