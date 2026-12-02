// Mide los FPS reales del paisaje con requestAnimationFrame y avisa una sola vez si hay que pasar al modo
// liviano (RNF-17). No interrumpe nada: la app solo cambia las capas que dibuja (ver mundo.css).
import { useEffect, useRef } from 'react'
import { crearDecisorFPS } from './rendimiento.js'

export function useModoLiviano(activo, alDecidir) {
  const aviso = useRef(alDecidir)
  aviso.current = alDecidir
  useEffect(() => {
    if (!activo) return
    const decisor = crearDecisorFPS()
    let id = requestAnimationFrame(function paso(t) {
      if (decisor.cuadro(t)) return aviso.current?.(Math.round(decisor.fps))
      id = requestAnimationFrame(paso)
    })
    return () => cancelAnimationFrame(id)
  }, [activo])
}
