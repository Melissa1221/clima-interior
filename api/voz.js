// Función de Vercel: POST /api/voz { texto } -> audio/mpeg
import { responderVoz } from '../server/voz.mjs'

export default async function handler(req, res) {
  const r = await responderVoz({
    metodo: req.method,
    cuerpo: req.body,
    ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida',
    origen: req.headers.origin,
    host: req.headers.host,
  })
  res.setHeader('Cache-Control', 'no-store')
  if (r.tipo) { res.setHeader('Content-Type', r.tipo); return res.status(200).send(r.cuerpo) }
  res.status(r.estado).json(r.cuerpo)
}
