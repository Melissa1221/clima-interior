// Volumen del micrófono para el paisaje que escucha (RF-31, HU-01 Esc. 2). El audio se analiza en el
// teléfono con un AnalyserNode y no se guarda ni se envía: solo sale un número de 0 a 1 por cuadro.

// RMS de una muestra en el dominio del tiempo (Uint8Array, silencio = 128), llevado a 0..1.
// La voz normal queda entre 0,3 y 0,8; GANANCIA evita que haya que gritar.
const GANANCIA = 4
const PISO = 0.02 // ruido de fondo que no cuenta como voz
export function nivelRMS(muestras) {
  if (!muestras?.length) return 0
  let suma = 0
  for (const v of muestras) {
    const x = (v - 128) / 128
    suma += x * x
  }
  const rms = Math.sqrt(suma / muestras.length)
  return rms < PISO ? 0 : Math.min(1, rms * GANANCIA)
}

// Sube rápido cuando hablas y baja despacio cuando callas: la niebla vuelve lentamente (HU-01 Esc. 2)
export const SUBIDA = 0.35
export const BAJADA = 0.03
export function suavizar(previo, objetivo, { subida = SUBIDA, bajada = BAJADA } = {}) {
  const k = objetivo > previo ? subida : bajada
  const n = previo + (objetivo - previo) * k
  return n < 0.001 ? 0 : n
}

// Abre el micrófono y llama a alNivel(0..1) en cada cuadro. Sin micrófono o sin Web Audio no hace nada.
// Devuelve una función para cerrar todo (pistas del micrófono, contexto de audio y el bucle).
export async function escucharVolumen({ alNivel, w = window } = {}) {
  const Ctx = w.AudioContext || w.webkitAudioContext
  if (!Ctx || !w.navigator?.mediaDevices?.getUserMedia || /Android|iP(hone|ad|od)|SamsungBrowser/i.test(w.navigator.userAgent ?? '') || (w.navigator.platform === 'MacIntel' && w.navigator.maxTouchPoints > 1)) return () => {} // celulares: abrir el micrófono dos veces (dictado + volumen) cierra la pestaña
  let cerrado = false
  let cuadro = null
  let ctx = null
  let flujo = null
  const cerrar = () => {
    cerrado = true
    if (cuadro != null) w.cancelAnimationFrame(cuadro)
    flujo?.getTracks().forEach((t) => t.stop())
    ctx?.close?.().catch(() => {})
  }
  try {
    flujo = await w.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    if (cerrado) { cerrar(); return cerrar }
    ctx = new Ctx()
    // se reanuda sin esperar: si el navegador lo retiene, el paisaje solo tarda en reaccionar
    if (ctx.state === 'suspended') ctx.resume?.().catch(() => {})
    const analizador = ctx.createAnalyser()
    analizador.fftSize = 512
    ctx.createMediaStreamSource(flujo).connect(analizador)
    const muestras = new Uint8Array(analizador.fftSize)
    let nivel = 0
    const paso = () => {
      if (cerrado) return
      analizador.getByteTimeDomainData(muestras)
      nivel = suavizar(nivel, nivelRMS(muestras))
      alNivel?.(nivel)
      cuadro = w.requestAnimationFrame(paso)
    }
    paso()
  } catch {
    // sin permiso o sin micrófono: el paisaje simplemente no reacciona; el dictado sigue por su cuenta
    cerrar()
  }
  return cerrar
}
