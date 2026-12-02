// Ritual de cierre (RF-30, HU-14 «Cerrar mi día con calma»): breve y opcional. Tres pasos:
// 1) tus tres palabras del día y la confirmación de que quedó guardado, 2) una exhalación guiada de medio minuto
// con el mismo ritmo y la misma Garúa que «Respirar con la lluvia» del Refugio, 3) una frase de cierre con Garúa
// dormida. El paisaje pasa con suavidad del cielo del día a uno calmo (sin animación con movimiento reducido).
// «Saltar» está en cada paso y termina el ritual; la X («Salir por ahora») lo deja guardado para retomarlo.
import { useEffect, useState } from 'react'
import Icono from '../componentes/Icono.jsx'
import { Boton } from '../componentes/Ui.jsx'
import { Escena, Suelo } from '../componentes/Escena.jsx'
import Garua from '../mundo/Garua.jsx'
import { sistemaPideMenosMovimiento, vibrar } from '../datos/accesibilidad.js'
import { EXHALACION, duracionExhalacion, fraseDeCierre } from '../datos/cierre.js'
import { decir } from '../voz/stt.js'

// Exhalación guiada: inhala 4 s mientras Garúa crece, exhala 6 s mientras se encoge; 3 veces y sigue sola.
// Con movimiento reducido nada cambia de tamaño: queda el texto y, si está activa, una vibración corta.
function Exhalar({ preferencias, onTerminar }) {
  const [paso, setPaso] = useState({ ciclo: 0, fase: 0 })
  const reducido = preferencias.movimientoReducido || sistemaPideMenosMovimiento()
  const [guia, seg] = EXHALACION.fases[paso.fase]
  const inhala = !guia.startsWith('Exhala')

  useEffect(() => {
    if (preferencias.describirEnVoz) decir(guia.replace('…', ''))
    if (reducido) vibrar(preferencias, 40)
    const t = setTimeout(() => {
      const fase = (paso.fase + 1) % EXHALACION.fases.length
      const ciclo = paso.ciclo + (fase === 0 ? 1 : 0)
      if (ciclo >= EXHALACION.ciclos) return onTerminar()
      setPaso({ ciclo, fase })
    }, seg * 1000)
    return () => clearTimeout(t)
  }, [paso]) // eslint-disable-line react-hooks/exhaustive-deps

  const escala = reducido ? 0.86 : inhala ? 1.1 : 0.8
  return (
    <div className="respiro cierre__respiro" data-fase={inhala ? 'inhala' : 'exhala'}>
      <h1 className="burbuja burbuja--centro display-s" aria-live="polite">{guia}</h1>
      <p className="sr">Respiración {paso.ciclo + 1} de {EXHALACION.ciclos}</p>
      <div className="respiro__garua cierre__garua">
        <div className="respiro__nube" style={{ transform: `scale(${escala})`, transitionDuration: reducido ? '0ms' : `${seg}s` }}>
          <Garua estado={!inhala && !reducido ? 'exhala' : 'inhala'} tam={200} animacion="ninguna" />
        </div>
      </div>
    </div>
  )
}

export default function Cierre({ cabecera, capas, clima, palabras = [], fecha, preferencias, paso = 'palabras', onPaso, onSaltar, onTerminar }) {
  const saltar = <Boton tipo="texto" onClick={onSaltar}>Saltar</Boton>

  if (paso === 'exhalar') {
    return (
      <>
        <Escena key="exhalar" clima={clima} hy={330} suelo={440} flores="inicio" brillo={[188, 300]} mar={false} capas={capas} cabecera={cabecera}
          className="escena--cierre">
          <Exhalar preferencias={preferencias} onTerminar={() => onPaso('fin')} />
        </Escena>
        <Suelo>
          <p className="meta cap--centro">Tres respiraciones · medio minuto ({duracionExhalacion()} s). Sigue a tu ritmo.</p>
          {saltar}
        </Suelo>
      </>
    )
  }

  if (paso === 'fin') {
    return (
      <>
        <Escena key="fin" clima="nublado" hy={330} suelo={440} flores="inicio" brillo={[188, 300]} capas={capas} cabecera={cabecera}
          className="escena--cierre" garua={{ estado: 'dormida', tam: 150, x: 'calc(50% - 75px)', y: 8 }}>
          <div className="despedida">
            <h1 className="burbuja burbuja--centro display-s">Tu día queda cerrado</h1>
          </div>
        </Escena>
        <Suelo>
          <p className="cuerpo-l cierre__frase">{fraseDeCierre(fecha)}</p>
          <Boton onClick={onTerminar}>Hasta mañana</Boton>
        </Suelo>
      </>
    )
  }

  return (
    <>
      <Escena key="palabras" clima={clima} hy={330} suelo={440} flores="inicio" brillo={[188, 300]} capas={capas} cabecera={cabecera}
        className="escena--cierre" garua={{ estado: 'despedida', tam: 150, x: 'calc(50% - 75px)', y: 8 }}>
        <div className="despedida">
          <h1 className="burbuja burbuja--centro display-s">Cerremos tu día con calma</h1>
        </div>
      </Escena>
      <Suelo>
        {palabras.length > 0 && (
          <>
            <h2 className="etiqueta" id="palabras-titulo">Tu día en {palabras.length === 3 ? 'tres palabras' : 'pocas palabras'}</h2>
            <ul className="cierre__palabras" aria-labelledby="palabras-titulo">
              {palabras.map((p) => <li key={p} className="cierre__palabra">{p}</li>)}
            </ul>
          </>
        )}
        <p className="cap"><Icono nombre="lock" tam={16} />Tu día quedó guardado solo en este teléfono.</p>
        <div className="pila">
          <Boton icono="respiro" onClick={() => onPaso('exhalar')}>Exhalar juntos</Boton>
          {saltar}
        </div>
      </Suelo>
    </>
  )
}
