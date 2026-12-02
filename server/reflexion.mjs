// Proxy del LLM (RF-18, RNF-16, RNF-12). La clave vive aquí, en el servidor, y nunca llega al navegador.
// El navegador manda solo el relato y la preferencia de largo; el prompt se arma aquí, así nadie puede usar el
// proxy como un chat abierto. No se guarda ni se registra el relato.
import { PROMPT } from '../src/llm/proveedores.js'

export const MAX_CARACTERES = 3000
const ESPERA_MS = 9000
const POR_MINUTO = 20
const visitas = new Map()

// Límite simple por IP (mejor esfuerzo: cada instancia lleva su propia cuenta)
export function dentroDelLimite(ip, ahora = Date.now()) {
  const recientes = (visitas.get(ip) || []).filter((t) => ahora - t < 60_000)
  if (recientes.length >= POR_MINUTO) return false
  recientes.push(ahora)
  visitas.set(ip, recientes)
  return true
}

// Valida la entrada. Devuelve { error } o { texto, contexto }.
export function leerPedido(cuerpo) {
  const texto = typeof cuerpo?.texto === 'string' ? cuerpo.texto.trim() : ''
  if (!texto) return { error: 'falta el relato' }
  if (texto.length > MAX_CARACTERES) return { error: `el relato pasa de ${MAX_CARACTERES} caracteres` }
  // Del contexto solo pasa la preferencia de largo; nada del diario (RF-22)
  return { texto, contexto: { frasesCortas: cuerpo?.contexto?.frasesCortas === true } }
}

async function groq(prompt, env) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model: env.GROQ_MODELO || 'openai/gpt-oss-120b',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(ESPERA_MS),
  })
  const datos = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`groq HTTP ${res.status}`)
  return JSON.parse(datos.choices?.[0]?.message?.content ?? '')
}

// Responde { estado, cuerpo }. Independiente del servidor: lo usan la función de Vercel y el modo dev de Vite.
export async function responder({ metodo, cuerpo, ip = 'local', origen, host }, env = process.env, llamar = groq) {
  if (metodo !== 'POST') return { estado: 405, cuerpo: { error: 'solo POST' } }
  if (origen && host && new URL(origen).host !== host) return { estado: 403, cuerpo: { error: 'origen no permitido' } }
  if (!dentroDelLimite(ip)) return { estado: 429, cuerpo: { error: 'demasiadas solicitudes, espera un minuto' } }
  const pedido = leerPedido(cuerpo)
  if (pedido.error) return { estado: 400, cuerpo: { error: pedido.error } }
  if (!env.GROQ_API_KEY) return { estado: 503, cuerpo: { error: 'IA no configurada en el servidor' } }
  try {
    return { estado: 200, cuerpo: await llamar(PROMPT(pedido.texto, pedido.contexto), env) }
  } catch (err) {
    // Solo el tipo de error, nunca el relato (RNF-12)
    // (un JSON.parse que falla copia en su mensaje un trozo de la respuesta: de ese error va solo el nombre)
    const falla = err.name === 'TimeoutError' ? 'tiempo agotado' : /^groq HTTP \d{3}$/.test(err.message) ? err.message : err.name
    console.warn('reflexion:', falla)
    return { estado: 502, cuerpo: { error: 'la IA no respondió' } }
  }
}
