import { CLIMAS, climaColectivo, mensajeDeClima, nuevoId, seudonimo } from './mensaje.js'
import { crearCola, crearFiltroDuplicados, leerCola } from './cola.js'

// Lógica de una sala de clima compartido (RF-26 a RF-29), independiente de React y del transporte.
// Cada participante anuncia "hola"; quien lo recibe por primera vez responde con su propio "hola"
// y su clima, así quien entra tarde ve la sala completa sin que exista un servidor con estado.
// Todo lo que se envía pasa por una cola persistente (RF-20, RNF-21): sin red se guarda y sale en orden al volver.

// Clave secreta de quien crea la sala: con ella el relé le reconoce como creadora si se reconecta
const nuevaClave = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')

export function crearSala({ codigo, creador = false, transporte, crearTransporte, almacen, alCambio = () => {} }) {
  // Si esta pestaña ya estaba en la sala (recargó la página), retoma su identidad y sus pendientes
  const previa = leerCola(codigo, almacen)
  const yo = previa ? { id: previa.de, creador: previa.creador } : { id: nuevoId(), creador }
  const clave = previa?.clave ?? (yo.creador ? nuevaClave() : null)
  const cola = crearCola({ codigo, de: yo.id, creador: yo.creador, clave, almacen })
  transporte ??= crearTransporte({ crear: yo.creador, clave })

  const otros = new Map()
  const expulsados = new Set()
  const ocultos = new Set() // a quienes reporté: no los veo más en esta sala (RF-29)
  const reportes = new Map() // solo la creadora: id -> { r, n, quienes }
  const esNuevo = crearFiltroDuplicados()
  let miClima = null
  let conexion = transporte.conectado() ? 'conectada' : 'sin conexión'
  let fin = null

  const enviar = (m) => {
    if (fin) return
    cola.encolar(m)
    cola.vaciar(transporte.enviar)
  }
  const hola = () => enviar({ tipo: 'hola', de: yo.id, creador: yo.creador ? 1 : 0 })
  const esCreador = (id) => otros.get(id)?.creador

  function terminar(motivo) {
    if (fin) return
    fin = motivo
    cola.borrar()
    transporte.cerrar()
    avisar()
  }

  function estado() {
    const lista = [...otros.values()].map((p) => ({ ...p, seudonimo: seudonimo(p.id) }))
    const climas = [miClima, ...lista.map((p) => p.clima)].filter(Boolean)
    return {
      codigo,
      transporte: transporte.tipo,
      conexion,
      pendientes: cola.pendientes(),
      yo: { ...yo, seudonimo: seudonimo(yo.id), clima: miClima },
      otros: lista,
      colectivo: climaColectivo(climas),
      reportes: [...reportes].filter(([id]) => otros.has(id))
        .map(([id, { r, n }]) => ({ id, seudonimo: seudonimo(id), motivo: r, n })),
      fin,
    }
  }
  const avisar = () => alCambio(estado())

  function anotarReporte(a, r, n, quien) {
    if (!yo.creador) return
    const previo = reportes.get(a) ?? { quienes: new Set(), n: 0 }
    if (quien) previo.quienes.add(quien)
    reportes.set(a, { quienes: previo.quienes, r, n: n ?? previo.quienes.size })
  }

  transporte.alMensaje((m) => {
    if (fin || m.de === yo.id || expulsados.has(m.de) || ocultos.has(m.de) || !esNuevo(m)) return
    if (m.tipo === 'hola') {
      const nuevo = !otros.has(m.de)
      otros.set(m.de, { id: m.de, creador: m.creador === 1, clima: otros.get(m.de)?.clima ?? null })
      if (nuevo) {
        hola()
        if (miClima) enviar(mensajeDeClima(yo.id, miClima))
      }
    } else if (m.tipo === 'clima') {
      const p = otros.get(m.de) ?? { id: m.de, creador: false }
      otros.set(m.de, { ...p, clima: CLIMAS[m.c] })
    } else if (m.tipo === 'retirar') {
      if (otros.has(m.de)) otros.set(m.de, { ...otros.get(m.de), clima: null })
    } else if (m.tipo === 'adios') {
      otros.delete(m.de)
    } else if (m.tipo === 'expulsar' && esCreador(m.de)) {
      if (m.a === yo.id) return terminar('expulsado')
      otros.delete(m.a)
      expulsados.add(m.a)
    } else if (m.tipo === 'cerrar' && esCreador(m.de)) {
      return terminar('cerrada')
    } else if (m.tipo === 'reporte') {
      // Con relé: llega solo a la creadora, ya contado y sin decir quién reportó
      anotarReporte(m.a, m.r, m.n)
    } else if (m.tipo === 'reportar') {
      // Demo local (sin relé): la creadora cuenta a las personas distintas que reportaron
      anotarReporte(m.a, m.r, null, m.de)
    } else return
    avisar()
  })

  transporte.alAbrir(({ reconexion }) => {
    if (reconexion) {
      // Mientras no había red el relé avisó que me fui: me vuelvo a presentar y, si nada de lo pendiente
      // cambia mi clima, lo reenvío para que la sala lo vuelva a ver
      const cambiaMiClima = cola.tiene(['clima', 'retirar'])
      hola()
      if (miClima && !cambiaMiClima) enviar(mensajeDeClima(yo.id, miClima))
    }
    cola.vaciar(transporte.enviar)
    avisar()
  })
  transporte.alEstado((e) => {
    conexion = e
    avisar()
  })

  // Si el servidor corta la conexión, la razón dice por qué (expulsado, cerrada, caducó)
  transporte.alCerrar((codigoWs, razon) => terminar(['expulsado', 'cerrada', 'caducó', 'llena'].includes(razon) ? razon : 'desconectado'))

  if (previa) cola.vaciar(transporte.enviar) // pendientes de antes de recargar, antes que el nuevo "hola"
  hola()
  queueMicrotask(avisar)

  return {
    estado,
    compartir(clima) {
      if (!CLIMAS.includes(clima)) return
      miClima = clima
      enviar(mensajeDeClima(yo.id, clima))
      avisar()
    },
    retirar() {
      miClima = null
      enviar({ tipo: 'retirar', de: yo.id })
      avisar()
    },
    expulsar(id) {
      if (!yo.creador || !otros.has(id)) return
      enviar({ tipo: 'expulsar', de: yo.id, a: id })
      otros.delete(id)
      expulsados.add(id)
      avisar()
    },
    // RF-29: solo viaja a quién (su id efímero, del que sale el seudónimo) y el índice del motivo.
    // Desde ya no lo veo; la creadora recibe la cuenta de reportes y decide si le saca.
    reportar(id, motivo) {
      if (!otros.has(id) || !Number.isInteger(motivo)) return
      enviar({ tipo: 'reportar', de: yo.id, a: id, r: motivo })
      otros.delete(id)
      ocultos.add(id)
      avisar()
    },
    cerrar() {
      if (!yo.creador) return
      enviar({ tipo: 'cerrar', de: yo.id })
      terminar('cerrada')
    },
    salir() {
      enviar({ tipo: 'adios', de: yo.id })
      terminar('salí')
    },
  }
}
