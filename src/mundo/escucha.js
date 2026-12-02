// El paisaje que escucha (RF-31, HU-01 Esc. 2): mientras grabas, tu voz disipa la niebla, aviva la luz y
// agranda los anillos de Garúa; al callar todo vuelve despacio. Se escribe en una variable CSS (--voz) del
// <html>, sin re-render de React por cuadro. Con movimiento reducido (app o sistema) no se activa.
import { useEffect } from 'react'
import { escucharVolumen } from '../voz/volumen.js'

export function usePaisajeQueEscucha(activo) {
  useEffect(() => {
    if (!activo) return
    const html = document.documentElement
    html.dataset.voz = 'activa'
    let cerrar = () => {}
    let vivo = true
    escucharVolumen({ alNivel: (n) => html.style.setProperty('--voz', n.toFixed(3)) }).then((c) => {
      if (vivo) cerrar = c
      else c()
    })
    return () => {
      vivo = false
      cerrar()
      delete html.dataset.voz
      html.style.removeProperty('--voz')
    }
  }, [activo])
}
