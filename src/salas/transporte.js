import { validarMensaje } from './mensaje.js'

// Capa de transporte de las salas. Igual que la capa LLM, la interfaz no sabe cuál se usa:
//  - "servidor": WebSocket al relé de server/salas.mjs (varios dispositivos). Se activa con VITE_SALAS_URL.
//  - "local": BroadcastChannel entre pestañas del mismo navegador (demo sin servidor).
// Ambos validan cada mensaje al enviar y al recibir (RNF-13): lo que no cumple el esquema se descarta.
// enviar(m) devuelve true solo si el mensaje salió; si no hay conexión devuelve false y la sala lo deja en su
// cola (src/salas/cola.js) para mandarlo al reconectar (RF-20, RNF-21).

export function transporteLocal(codigo) {
  const canal = new BroadcastChannel(`clima-interior:sala:${codigo}`)
  let alMensaje = () => {}
  canal.onmessage = (e) => validarMensaje(e.data) && alMensaje(e.data)
  return {
    tipo: 'local',
    conectado: () => true,
    enviar: (m) => {
      if (!validarMensaje(m)) return true // inválido: se descarta, no se reintenta
      canal.postMessage(m)
      return true
    },
    alMensaje: (cb) => { alMensaje = cb },
    alAbrir: () => {},
    alEstado: () => {},
    alCerrar: () => {},
    reconectar: () => {},
    cerrar: () => canal.close(),
  }
}

// RNF-15: en una página https solo se acepta wss:// (cifrado). ws:// queda para desarrollo en http://localhost.
// Si la dirección no es segura se devuelve null y la app cae al modo demo, que nunca sale del navegador.
export function urlDeSalas(url = import.meta.env?.VITE_SALAS_URL, protocoloPagina = globalThis.location?.protocol) {
  if (!url) return null
  let u
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.protocol === 'wss:') return url
  if (u.protocol === 'ws:' && protocoloPagina !== 'https:') return url
  return null
}

// Los cierres 4xxx los decide el relé (expulsado, cerrada, caducó, llena): son definitivos.
// Cualquier otro (red caída, servidor reiniciado) se reintenta con espera creciente.
const esDefinitivo = (codigoWs) => codigoWs >= 4000 && codigoWs < 5000

export function transporteServidor(codigo, url, {
  crear = false, clave = null, esperaMs = 500, esperaMaxMs = 10_000, WS = globalThis.WebSocket,
} = {}) {
  if (!urlDeSalas(url)) throw new Error('El relé de salas debe usar wss:// en una página https (RNF-15)')
  let ws = null
  let abrioAlgunaVez = false
  let terminado = false
  let intentos = 0
  let reloj = null
  let alMensaje = () => {}
  let alCerrar = () => {}
  let alAbrir = () => {}
  let alEstado = () => {}

  function conectar() {
    clearTimeout(reloj)
    if (terminado) return
    const q = new URLSearchParams({ sala: codigo })
    // crear solo en el primer intento: si la sala se cerró mientras no había red, no se vuelve a abrir
    if (crear && !abrioAlgunaVez) q.set('crear', '1')
    if (clave) q.set('clave', clave)
    const actual = new WS(`${url}?${q}`)
    ws = actual
    actual.onopen = () => {
      const reconexion = abrioAlgunaVez
      abrioAlgunaVez = true
      intentos = 0
      alEstado('conectada')
      alAbrir({ reconexion })
    }
    actual.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data)
        if (validarMensaje(m)) alMensaje(m)
      } catch {
        // mensaje roto: se ignora
      }
    }
    actual.onclose = (e) => {
      if (ws !== actual || terminado) return
      ws = null
      if (esDefinitivo(e.code)) {
        terminado = true
        return alCerrar(e.code, e.reason)
      }
      alEstado('sin conexión')
      reloj = setTimeout(conectar, Math.min(esperaMs * 2 ** intentos++, esperaMaxMs))
    }
  }

  // Al volver la red no se espera al siguiente reintento
  const alVolverRed = () => { if (!ws) conectar() }
  globalThis.addEventListener?.('online', alVolverRed)

  conectar()

  return {
    tipo: 'servidor',
    conectado: () => ws?.readyState === 1,
    enviar(m) {
      if (!validarMensaje(m)) return true
      if (ws?.readyState !== 1) return false
      ws.send(JSON.stringify(m))
      return true
    },
    alMensaje: (cb) => { alMensaje = cb },
    alCerrar: (cb) => { alCerrar = cb },
    alAbrir: (cb) => { alAbrir = cb },
    alEstado: (cb) => { alEstado = cb },
    reconectar: alVolverRed,
    cerrar() {
      terminado = true
      clearTimeout(reloj)
      globalThis.removeEventListener?.('online', alVolverRed)
      ws?.close()
    },
  }
}

// 'servidor' si el deploy configuró un relé seguro; si no, 'local' (demo entre pestañas). La interfaz lo rotula.
export const modoDeSalas = () => (urlDeSalas() ? 'servidor' : 'local')

export function crearTransporte(codigo, opciones) {
  const url = urlDeSalas()
  return url ? transporteServidor(codigo, url, opciones) : transporteLocal(codigo)
}
