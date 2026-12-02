// Subtítulo de lo que la app dice en voz alta (RNF-08, HU-17): aparece en el mismo cuadro en que empieza la voz
// y se queda el tiempo de leerlo. Si ese texto ya está en pantalla (la reflexión, la guía del respiro), no se repite.
// aria-hidden: quien usa lector de pantalla ya lo está escuchando; el subtítulo es para quien no oye.
import { useEffect, useState } from 'react'
import { EVENTO_DECIR } from '../voz/stt.js'

const normal = (t) => t.replace(/[…\s]+/g, ' ').trim()
export const duracionSubtitulo = (texto) => Math.max(3000, normal(texto).split(' ').length * 450)

export default function Subtitulo() {
  const [texto, setTexto] = useState(null)
  useEffect(() => {
    let reloj
    const alDecir = (e) => {
      const t = normal(String(e.detail ?? ''))
      clearTimeout(reloj)
      if (!t || normal(document.querySelector('#contenido')?.innerText ?? '').includes(t)) return setTexto(null)
      setTexto(t)
      reloj = setTimeout(() => setTexto(null), duracionSubtitulo(t))
    }
    window.addEventListener(EVENTO_DECIR, alDecir)
    return () => { window.removeEventListener(EVENTO_DECIR, alDecir); clearTimeout(reloj) }
  }, [])
  if (!texto) return null
  return <p className="subtitulo" aria-hidden="true">{texto}</p>
}
