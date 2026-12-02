// ≥30 FPS con modo liviano automático (RNF-17, HU-01 Esc. 3). Lógica pura: recibe la hora de cada cuadro y
// decide si el paisaje debe aligerarse. Si los FPS de la última ventana de 1 s quedan bajo el mínimo durante
// 3 s seguidos, pasa a liviano y ya no vuelve (un teléfono lento no se vuelve rápido en la misma sesión).
export const FPS_MINIMO = 30
export const SOSTENIDO_MS = 3000
const VENTANA_MS = 1000
const PAUSA_MS = 1000 // un hueco así es una pestaña oculta o la app en pausa, no un teléfono lento

export function crearDecisorFPS({ minimo = FPS_MINIMO, sostenido = SOSTENIDO_MS, ventana = VENTANA_MS } = {}) {
  let cuadros = []
  let desde = null
  let bajoDesde = null
  let liviano = false
  let fps = null
  return {
    // t: ms (performance.now o el argumento de requestAnimationFrame). Devuelve true si hay que aligerar.
    cuadro(t) {
      if (liviano) return true
      const previo = cuadros.at(-1)
      if (previo == null || t - previo > PAUSA_MS) { cuadros = []; desde = t; bajoDesde = null }
      cuadros.push(t)
      while (cuadros[0] < t - ventana) cuadros.shift()
      if (t - desde < ventana) return false // todavía no hay una ventana completa
      fps = ((cuadros.length - 1) * 1000) / Math.max(1, t - cuadros[0])
      if (fps < minimo) {
        bajoDesde ??= t
        if (t - bajoDesde >= sostenido) liviano = true
      } else {
        bajoDesde = null
      }
      return liviano
    },
    get fps() { return fps },
    get liviano() { return liviano },
  }
}
