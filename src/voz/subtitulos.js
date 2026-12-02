// Subtítulos de la voz (RF-09, HU-17 Esc. 1): qué palabra se está leyendo. Lógica pura, sin navegador.
// Si el motor avisa cada palabra (onboundary) se usa ese aviso; si no, se estima por el largo de cada palabra.

// Palabras del texto con su posición en caracteres: { texto, inicio, fin }
export function palabrasDe(texto) {
  return [...String(texto ?? '').matchAll(/\S+/g)].map((m) => ({ texto: m[0], inicio: m.index, fin: m.index + m[0].length }))
}

// Índice de la palabra que contiene el carácter (o la siguiente, si cae en un espacio). Fuera del texto: la última.
export function indiceEnCaracter(palabras, caracter) {
  if (!palabras.length) return -1
  const i = palabras.findIndex((p) => caracter < p.fin)
  return i === -1 ? palabras.length - 1 : i
}

// Ritmo de lectura en español a velocidad 1. Las pausas de puntuación pesan como letras extra.
export const PALABRAS_POR_MINUTO = 165
const LETRAS_POR_PALABRA = 5.5

// Cuándo empieza cada palabra, en ms desde que empieza la voz
export function horario(palabras, { ppm = PALABRAS_POR_MINUTO } = {}) {
  const msPorLetra = 60000 / ppm / LETRAS_POR_PALABRA
  const inicios = []
  let t = 0
  for (const p of palabras) {
    inicios.push(Math.round(t))
    const pausa = /[.?!…]$/.test(p.texto) ? 6 : /[,;:]$/.test(p.texto) ? 3 : 1
    t += (p.texto.length + pausa) * msPorLetra
  }
  return { inicios, total: Math.round(t) }
}

// Palabra que toca a los `ms` de empezar según el horario (-1 antes de empezar o al terminar)
export function indiceEstimado({ inicios, total }, ms) {
  if (ms < 0 || ms >= total || !inicios.length) return -1
  let i = 0
  while (i + 1 < inicios.length && inicios[i + 1] <= ms) i++
  return i
}

// Sigue la lectura: estima por tiempo hasta que el motor avise con onboundary, y desde ahí confía en el motor.
// reloj: { ahora(), cada(fn, ms) -> id, parar(id) } para poder probarlo sin esperar.
export function crearSeguidor(texto, { alPalabra, ppm, reloj = relojReal() } = {}) {
  const palabras = palabrasDe(texto)
  const plan = horario(palabras, { ppm })
  let ultima = null
  let id = null
  let inicio = null
  let porMotor = false
  const emitir = (i) => {
    if (i === ultima) return
    ultima = i
    alPalabra?.(i)
  }
  const parar = () => { if (id != null) reloj.parar(id); id = null }
  return {
    palabras,
    empezar() {
      inicio = reloj.ahora()
      emitir(palabras.length ? 0 : -1)
      // pasado el tiempo estimado se queda en la última palabra hasta que el motor diga que terminó
      if (!porMotor) id = reloj.cada(() => {
        if (porMotor) return
        const i = indiceEstimado(plan, reloj.ahora() - inicio)
        emitir(i === -1 ? palabras.length - 1 : i)
      }, 80)
    },
    limite(caracter) {
      porMotor = true
      parar()
      emitir(indiceEnCaracter(palabras, caracter))
    },
    terminar() {
      parar()
      emitir(-1)
    },
  }
}

export const relojReal = () => ({
  ahora: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  cada: (fn, ms) => setInterval(fn, ms),
  parar: (id) => clearInterval(id),
})
