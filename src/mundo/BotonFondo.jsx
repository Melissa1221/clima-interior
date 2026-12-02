// «Poner como fondo del día» (RF-44, HU-32): solo si la persona lo toca. La imagen es solo el paisaje.
import { useContext, useState } from 'react'
import Icono from '../componentes/Icono.jsx'
import { Boton } from '../componentes/Ui.jsx'
import { TonoPaisaje } from '../componentes/Escena.jsx'
import { tonoDe } from '../datos/paisaje.js'
import { guardarComoFondo } from './fondo.js'

const AVISOS = {
  descargado: 'Listo: la imagen quedó en tus descargas. Ponla como fondo desde la galería o los ajustes del teléfono.',
  compartido: 'Listo. Si elegiste guardarla, ponla como fondo desde la galería.',
  cancelado: 'No se guardó nada.',
  error: 'No pudimos crear la imagen. Intenta de nuevo.',
}

export default function BotonFondo({ clima, fecha }) {
  const tono = useContext(TonoPaisaje)
  const [estado, setEstado] = useState(null) // null | 'creando' | 'descargado' | 'compartido' | 'cancelado' | 'error'
  async function crear() {
    setEstado('creando')
    try {
      setEstado(await guardarComoFondo({ clima, fecha, tono: tonoDe(tono) }))
    } catch {
      setEstado('error')
    }
  }
  return (
    <div className="fondo-dia">
      <Boton tipo="linea" icono="download" onClick={crear} disabled={estado === 'creando'}>Poner como fondo del día</Boton>
      <p className="cap"><Icono nombre="lock" tam={16} />La imagen tiene solo el paisaje: nada de lo que contaste.</p>
      <p className="cap" role="status">{estado === 'creando' ? 'Creando la imagen…' : AVISOS[estado] ?? ''}</p>
    </div>
  )
}
