// RNF-19: mide la latencia del LLM a través del mismo proxy que usa producción (p50 y p95 de N relatos).
// Uso: GROQ_API_KEY=... node scripts/medir-latencia.mjs [N] [pausa_ms]
// La pausa entre relatos imita el uso real (nadie hace 20 check-ins por minuto) y respeta la cuota gratuita.
import { responder } from '../server/reflexion.mjs'

const RELATOS = [
  'hoy tuve parcial y siento que me fue mal, estoy palteada',
  'fue un día tranqui, escuché música y descansé',
  'mucho trabajo, terminé reventado y sin pilas',
  'me peleé con mi hermana y me quedé triste',
  'aprobé el curso, qué chévere, estoy aliviada',
]
const n = Number(process.argv[2] || 20)
const pausa = Number(process.argv[3] || 3000)
const tiempos = []
let errores = 0
for (let i = 0; i < n; i++) {
  const t0 = performance.now()
  const r = await responder({ metodo: 'POST', cuerpo: { texto: RELATOS[i % RELATOS.length] }, ip: `medicion-${i}` })
  tiempos.push(performance.now() - t0)
  if (r.estado !== 200) errores++
  await new Promise((ok) => setTimeout(ok, pausa))
}
tiempos.sort((a, b) => a - b)
const p = (q) => (tiempos[Math.min(tiempos.length - 1, Math.ceil(q * tiempos.length) - 1)] / 1000).toFixed(2)
console.log(JSON.stringify({ n, errores, p50_s: Number(p(0.5)), p95_s: Number(p(0.95)), max_s: Number(p(1)) }))
