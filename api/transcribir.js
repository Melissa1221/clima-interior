// Función de Vercel: POST /api/transcribir (cuerpo: audio crudo) -> { texto }
import { responderTranscripcion } from '../server/transcribir.mjs'

export const config = { api: { bodyParser: false } }

export default async function handler(req, res) {
  const partes = []
  for await (const p of req) partes.push(p)
  const r = await responderTranscripcion({
    metodo: req.method,
    audio: Buffer.concat(partes),
    tipo: String(req.headers['content-type'] || ''),
    ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida',
    origen: req.headers.origin,
    host: req.headers.host,
  })
  res.setHeader('Cache-Control', 'no-store')
  res.status(r.estado).json(r.cuerpo)
}
