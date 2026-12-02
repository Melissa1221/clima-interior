// S28 · «No quiero profundizar» (RF-34, HU-22 Esc. 1): el día se guarda con lo mínimo y no hay más preguntas,
// ni reflexión, ni trampas, ni oferta de respiro. El cielo se ve neutro y calmo, sea cual sea el clima elegido.
import Icono from '../componentes/Icono.jsx'
import { Boton } from '../componentes/Ui.jsx'
import { Escena, Suelo } from '../componentes/Escena.jsx'

export default function GuardadoMinimo({ cabecera, capas, onListo }) {
  return (
    <>
      <Escena clima="neutral" hy={400} suelo={560} flores="inicio" brillo={[188, 300]} capas={capas} cabecera={cabecera} className="escena--despedida"
        garua={{ estado: 'neutral', tam: 170, x: 'calc(50% - 85px)', y: 8 }}>
        <div className="despedida">
          <h1 className="display-l">Tu día quedó guardado</h1>
          <p className="cuerpo">Sin más preguntas por hoy. Está bien no profundizar.</p>
        </div>
      </Escena>
      <Suelo>
        <p className="cap cap--centro"><Icono nombre="lock" tam={16} />Guardamos tu clima y lo que contaste, solo en este teléfono.</p>
        <Boton onClick={onListo}>Hasta mañana</Boton>
      </Suelo>
    </>
  )
}
