// Cola de salida (outbox) de una sala y filtro de duplicados (RF-20, RNF-21).
// El check-in vive en el teléfono; lo único que viaja son los mensajes de sala. Sin conexión se guardan aquí,
// en orden y con un número de secuencia "s" por emisor; al volver la red se envían en el mismo orden.
// Con (de, s) cada mensaje es único: el relé y quien recibe descartan lo repetido o lo que llega tarde.

import { HORAS_DE_VIDA } from './mensaje.js'

const PREFIJO = 'clima-interior:sala-cola:'

// sessionStorage: sobrevive a recargar la página, pero cada pestaña tiene la suya (dos pestañas en la misma
// sala no se confunden de identidad) y se va al cerrar la pestaña
function almacenPorDefecto() {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}

// Lo guardado de una sala (identidad efímera y pendientes) para retomarla tras recargar la página
export function leerCola(codigo, almacen = almacenPorDefecto()) {
  try {
    const d = JSON.parse(almacen?.getItem(PREFIJO + codigo) ?? 'null')
    const vigente = d && Date.now() - d.creada < HORAS_DE_VIDA * 3600 * 1000
    return vigente && Number.isInteger(d.de) && Number.isInteger(d.s) && Array.isArray(d.pendientes) ? d : null
  } catch {
    return null
  }
}

export function crearCola({ codigo, de, creador = false, clave = null, almacen = almacenPorDefecto() }) {
  const previa = leerCola(codigo, almacen)
  const datos = previa?.de === de ? previa : { de, creador, clave, creada: Date.now(), s: 0, pendientes: [] }

  let vaciando = false

  function guardar() {
    try {
      if (datos.pendientes.length || datos.s) almacen?.setItem(PREFIJO + codigo, JSON.stringify(datos))
    } catch {
      // almacenamiento lleno o bloqueado: la cola sigue en memoria
    }
  }

  return {
    // Numera el mensaje y lo deja pendiente; devuelve el mensaje numerado
    encolar(m) {
      const numerado = { ...m, s: ++datos.s }
      datos.pendientes.push(numerado)
      guardar()
      return numerado
    },
    // Envía en orden; se detiene en el primero que no sale (sin conexión) y lo conserva
    // Si enviar provoca otro envío (una respuesta inmediata), ese solo se encola: este mismo bucle lo saca después
    vaciar(enviar) {
      if (vaciando) return
      vaciando = true
      try {
        while (datos.pendientes.length) {
          if (!enviar(datos.pendientes[0])) break
          datos.pendientes.shift()
          guardar()
        }
      } finally {
        vaciando = false
      }
    },
    pendientes: () => datos.pendientes.length,
    tiene: (tipos) => datos.pendientes.some((m) => tipos.includes(m.tipo)),
    // Al salir de la sala no queda nada guardado (RNF-14)
    borrar() {
      try {
        almacen?.removeItem(PREFIJO + codigo)
      } catch {
        // nada que borrar
      }
    },
  }
}

// Devuelve una función que dice si un mensaje es nuevo. Por emisor recuerda la última secuencia vista:
// lo repetido o lo anterior se descarta. Los mensajes sin "s" (los que genera el relé) siempre pasan.
export function crearFiltroDuplicados() {
  const ultimos = new Map()
  return (m) => {
    if (m.s === undefined || m.de === undefined) return true
    if (m.s <= (ultimos.get(m.de) ?? 0)) return false
    ultimos.set(m.de, m.s)
    return true
  }
}
