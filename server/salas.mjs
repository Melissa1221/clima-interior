// Relé de salas de clima compartido (RF-26 a RF-29, RNF-13 a RNF-15).
// No guarda diarios ni texto: solo reenvía mensajes numéricos entre quienes tienen el mismo código.
// Uso: npm run salas  (puerto 8787; cambia con PUERTO=xxxx). En producción va detrás de TLS (wss://, RNF-15).
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import { validarMensaje, codigoValido, HORAS_DE_VIDA } from '../src/salas/mensaje.js'

const PUERTO = Number(process.env.PUERTO || 8787)
const MAX_PARTICIPANTES = 30
const VIDA_MS = HORAS_DE_VIDA * 3600 * 1000

// codigo -> { conexiones: Set, creador: ws | null, clave, expulsados: Set, vistos: Map, reportes: Map, caduca }
const salas = new Map()

function borrarSala(codigo, razon) {
  const sala = salas.get(codigo)
  if (!sala) return
  for (const ws of sala.conexiones) ws.close(4000, razon)
  clearTimeout(sala.reloj)
  salas.delete(codigo)
  console.log(`sala ${codigo.slice(0, 4)}… borrada (${razon})`)
}

const abierta = (ws) => ws.readyState === ws.OPEN

// RF-29: la creadora recibe a quién reportaron, el último motivo y cuántas personas distintas; nunca quién
function avisarReporte(sala, a) {
  const { r, quienes } = sala.reportes.get(a)
  if (sala.creador && abierta(sala.creador) && sala.creador.id !== a) {
    sala.creador.send(JSON.stringify({ tipo: 'reporte', a, r, n: quienes.size }))
  }
}

// RNF-15 / HU-13 Esc. 2: el relé no tiene diarios ni historiales. Toda petición HTTP que no sea abrir un
// WebSocket recibe 403: nadie, ni la creadora de una sala, puede pedir datos de otra persona.
const http = createServer((req, res) => {
  res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
  res.end('Prohibido: el relé de salas no guarda ni entrega diarios.')
})
const servidor = new WebSocketServer({ server: http })

servidor.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://x')
  const codigo = url.searchParams.get('sala')
  if (!codigoValido(codigo)) return ws.close(4001, 'código inválido')

  let sala = salas.get(codigo)
  const crear = url.searchParams.get('crear') === '1'
  if (!sala) {
    // Solo quien crea la sala puede abrirla; un código que no existe no se puede adivinar ni reabrir
    if (!crear) return ws.close(4004, 'caducó')
    const clave = url.searchParams.get('clave')
    sala = {
      conexiones: new Set(), creador: ws, clave: /^[0-9a-f]{32}$/.test(clave ?? '') ? clave : null,
      expulsados: new Set(), vistos: new Map(), reportes: new Map(), caduca: Date.now() + VIDA_MS,
    }
    sala.reloj = setTimeout(() => borrarSala(codigo, 'caducó'), VIDA_MS) // RNF-14: nada dura más de 24 h
    salas.set(codigo, sala)
  }
  if (sala.conexiones.size >= MAX_PARTICIPANTES) return ws.close(4003, 'llena')
  sala.conexiones.add(ws)
  ws.id = null
  // Quien creó la sala y se reconecta (se cayó la red) recupera su rol con la clave secreta que eligió al crearla
  if (sala.creador !== ws && sala.clave && url.searchParams.get('clave') === sala.clave) sala.creador = ws

  ws.on('message', (datos) => {
    let m
    try {
      m = JSON.parse(datos)
    } catch {
      return
    }
    // Interceptor (RNF-13): todo lo que no sea el esquema numérico se descarta
    if (!validarMensaje(m)) return
    // El primer mensaje fija la identidad efímera de la conexión; nadie puede hablar por otro
    ws.id ??= m.de
    if (m.de !== ws.id || sala.expulsados.has(ws.id)) return
    // RNF-21: (de, s) identifica cada mensaje; lo repetido o lo que llega fuera de orden no se reenvía
    if (m.s !== undefined) {
      if (m.s <= (sala.vistos.get(m.de) ?? 0)) return
      sala.vistos.set(m.de, m.s)
    }
    if (m.tipo === 'reporte') return // solo lo emite el relé
    if (m.tipo === 'reportar') {
      // No se reenvía a la sala: se cuenta (una vez por persona) y se avisa solo a la creadora
      if (![...sala.conexiones].some((o) => o.id === m.a)) return
      const rep = sala.reportes.get(m.a) ?? { quienes: new Set() }
      rep.quienes.add(m.de)
      rep.r = m.r
      sala.reportes.set(m.a, rep)
      return avisarReporte(sala, m.a)
    }
    if (m.tipo === 'hola' && sala.creador === ws && !ws.saludo) {
      ws.saludo = true
      // La creadora (re)conectada recibe los reportes que llegaron mientras no estaba
      for (const a of sala.reportes.keys()) avisarReporte(sala, a)
    }
    // El servidor decide quién es creador, no el cliente
    if (m.tipo === 'hola') m.creador = sala.creador === ws ? 1 : 0
    if ((m.tipo === 'expulsar' || m.tipo === 'cerrar') && sala.creador !== ws) return

    const txt = JSON.stringify(m)
    for (const otro of sala.conexiones) if (otro !== ws && otro.readyState === otro.OPEN) otro.send(txt)

    if (m.tipo === 'expulsar') {
      sala.expulsados.add(m.a)
      sala.reportes.delete(m.a)
      for (const otro of sala.conexiones) if (otro.id === m.a) otro.close(4000, 'expulsado')
    }
    if (m.tipo === 'cerrar') borrarSala(codigo, 'cerrada')
  })

  ws.on('close', () => {
    sala.conexiones.delete(ws)
    if (sala.creador === ws) sala.creador = null
    // Si ya se reconectó por otra conexión (la vieja tardó en caerse), no se avisa que se fue
    const sigue = [...sala.conexiones].some((o) => o.id === ws.id && abierta(o))
    if (ws.id && sala.conexiones.size && !sigue) {
      const adios = JSON.stringify({ tipo: 'adios', de: ws.id })
      for (const otro of sala.conexiones) otro.send(adios)
    }
  })
})

http.listen(PUERTO, () => console.log(`Relé de salas en ws://localhost:${PUERTO}`))
