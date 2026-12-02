// Subtítulo de la voz (RF-09, HU-17): mientras se lee la reflexión, la palabra que suena se resalta en el
// mismo texto que está sobre el paisaje. El texto no cambia (el lector de pantalla lee lo mismo); solo el resalte.
import { useCallback, useEffect, useRef, useState } from 'react'
import { callar, decir } from './index.js'

export function useLectura() {
  const [palabra, setPalabra] = useState(-1)
  const [leyendo, setLeyendo] = useState(false)
  const actual = useRef(null)
  const turno = useRef(0) // los avisos de una lectura anterior ya no mueven el subtítulo
  const detener = useCallback(() => {
    turno.current++
    actual.current?.cancelar()
    actual.current = null
    setLeyendo(false)
    setPalabra(-1)
  }, [])
  const leer = useCallback((texto) => {
    const mio = ++turno.current
    actual.current?.cancelar()
    callar()
    setLeyendo(true)
    actual.current = decir(texto, {
      alPalabra: (i) => { if (turno.current === mio) setPalabra(i) },
      alTerminar: () => { if (turno.current === mio) { actual.current = null; setLeyendo(false); setPalabra(-1) } },
    })
  }, [])
  useEffect(() => () => { turno.current++; actual.current?.cancelar() }, [])
  return { palabra, leyendo, leer, detener }
}

// Mismo texto, partido en palabras; la que suena lleva .palabra--leida (fondo y subrayado, no solo color)
export function TextoLeido({ texto, palabra = -1 }) {
  if (palabra < 0) return texto
  let n = -1
  return String(texto).split(/(\s+)/).map((trozo, i) => {
    if (!trozo || /^\s+$/.test(trozo)) return trozo
    n++
    return <span key={i} className={n === palabra ? 'palabra palabra--leida' : 'palabra'} aria-current={n === palabra ? 'true' : undefined}>{trozo}</span>
  })
}
