// Función de Vercel: POST /api/reflexion { texto, contexto: { frasesCortas } } -> { emociones, reflexion, trampas }
import { responder } from '../server/reflexion.mjs'

export default async function handler(req, res) {
  const { estado, cuerpo } = await responder({
    metodo: req.method,
    cuerpo: req.body,
    ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida',
    origen: req.headers.origin,
    host: req.headers.host,
  })
  res.setHeader('Cache-Control', 'no-store')
  res.status(estado).json(cuerpo)
}
