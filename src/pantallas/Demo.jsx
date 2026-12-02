// Demo modificable y restablecible (RNF-30, HU-26 Esc. 2): en un día de ejemplo se puede cambiar el clima, y
// «Restablecer la demo» (con confirmación) devuelve los 30 días como al inicio. El diario de la persona no se toca.
import { useState } from 'react'
import Icono from '../componentes/Icono.jsx'
import { Boton, ElegirClima, HojaInferior } from '../componentes/Ui.jsx'

export function EditarDiaDemo({ clima, onCambiar }) {
  return (
    <section className="demo-editar" aria-labelledby="demo-editar-titulo">
      <h2 id="demo-editar-titulo" className="titulo-s">Prueba la demo</h2>
      <p className="meta">Cambia el clima de este día de ejemplo. Tu diario no cambia.</p>
      <ElegirClima valor={clima} onElegir={onCambiar} etiqueta="Clima de este día de ejemplo" />
    </section>
  )
}

export function RestablecerDemo({ cambios, onRestablecer }) {
  const [confirmar, setConfirmar] = useState(false)
  const [listo, setListo] = useState(false)
  return (
    <div className="demo-restablecer">
      <p className="cap" role="status">
        {listo ? <><Icono nombre="check" tam={16} />La demo volvió a como estaba al inicio.</>
          : cambios > 0 ? <><Icono nombre="info" tam={16} />Cambiaste {cambios === 1 ? '1 día' : `${cambios} días`} de la demo.</> : null}
      </p>
      <Boton tipo="linea" icono="historial" onClick={() => setConfirmar(true)}>Restablecer la demo</Boton>
      {confirmar && (
        <HojaInferior titulo="¿Restablecer la demo?" id="demo-titulo" onCerrar={() => setConfirmar(false)}>
          <div className="hoja__cuerpo">
            <p>Vuelven los 30 días de ejemplo como al inicio y se borran los cambios que hiciste en la demo.</p>
            <p>Tu diario y tus ajustes no cambian.</p>
          </div>
          <div className="pila pila--centro">
            <Boton onClick={() => { onRestablecer(); setConfirmar(false); setListo(true) }}>Restablecer</Boton>
            <Boton tipo="texto" onClick={() => setConfirmar(false)}>Cancelar</Boton>
          </div>
        </HojaInferior>
      )}
    </div>
  )
}
