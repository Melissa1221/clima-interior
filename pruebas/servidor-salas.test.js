// Prueba de integración del relé: levanta el servidor real y conecta clientes WebSocket
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawn } from 'node:child_process'
import WebSocket from 'ws'
import { generarCodigo, CLIMAS } from '../src/salas/mensaje.js'
import { crearSala } from '../src/salas/sala.js'
import { transporteServidor } from '../src/salas/transporte.js'

const PUERTO = 8800 + Math.floor(Math.random() * 100)
let srv
const esperar = (ms = 60) => new Promise((r) => setTimeout(r, ms))

function cliente(codigo, crear = false, extra = '') {
  const ws = new WebSocket(`ws://localhost:${PUERTO}?sala=${codigo}${crear ? '&crear=1' : ''}${extra}`)
  const c = { ws, recibidos: [], cierre: null }
  ws.on('message', (d) => c.recibidos.push(JSON.parse(d)))
  ws.on('close', (code, razon) => { c.cierre = String(razon) })
  c.listo = new Promise((r) => ws.on('open', r))
  c.enviar = (m) => ws.send(JSON.stringify(m))
  return c
}

beforeAll(async () => {
  srv = spawn('node', ['server/salas.mjs'], { env: { ...process.env, PUERTO: String(PUERTO) } })
  await new Promise((r) => srv.stdout.once('data', r))
})
afterAll(() => srv.kill())

describe('relé de salas', () => {
  it('no deja entrar a una sala que no existe', async () => {
    const c = cliente(generarCodigo())
    await esperar(150)
    expect(c.cierre).toBe('caducó')
  })

  it('reenvía solo mensajes numéricos y el creador lo decide el servidor', async () => {
    const codigo = generarCodigo()
    const a = cliente(codigo, true); await a.listo
    const b = cliente(codigo); await b.listo
    a.enviar({ tipo: 'hola', de: 1, creador: 1 })
    b.enviar({ tipo: 'hola', de: 2, creador: 1 }) // miente: dice ser creador
    b.enviar({ tipo: 'clima', de: 2, c: 2, v: -0.4, nota: 'texto' }) // rechazado
    b.enviar({ tipo: 'clima', de: 3, c: 2, v: -0.4 }) // se hace pasar por otro: rechazado
    b.enviar({ tipo: 'clima', de: 2, c: 2, v: -0.4 })
    await esperar()
    expect(a.recibidos).toEqual([
      { tipo: 'hola', de: 2, creador: 0 },
      { tipo: 'clima', de: 2, c: 2, v: -0.4 },
    ])
    a.ws.close(); b.ws.close()
  })

  it('HU-13: solo el creador expulsa y cierra', async () => {
    const codigo = generarCodigo()
    const a = cliente(codigo, true); await a.listo
    const b = cliente(codigo); await b.listo
    const c = cliente(codigo); await c.listo
    a.enviar({ tipo: 'hola', de: 1, creador: 1 })
    b.enviar({ tipo: 'hola', de: 2, creador: 0 })
    c.enviar({ tipo: 'hola', de: 3, creador: 0 })
    await esperar()
    b.enviar({ tipo: 'expulsar', de: 2, a: 3 })
    await esperar()
    expect(c.cierre).toBeNull()
    a.enviar({ tipo: 'expulsar', de: 1, a: 3 })
    await esperar()
    expect(c.cierre).toBe('expulsado')
    a.enviar({ tipo: 'cerrar', de: 1 })
    await esperar()
    expect(b.cierre).toBe('cerrada')
  })
})

describe('reportar (RF-29)', () => {
  it('cuenta personas distintas, avisa solo a la creadora y nunca reenvía el reporte a la sala', async () => {
    const codigo = generarCodigo()
    const [a, b, c, d] = [cliente(codigo, true), cliente(codigo), cliente(codigo), cliente(codigo)]
    await Promise.all([a, b, c, d].map((x) => x.listo))
    ;[a, b, c, d].forEach((x, i) => x.enviar({ tipo: 'hola', de: i + 1, creador: 0 }))
    await esperar()
    for (const x of [a, b, c, d]) x.recibidos.length = 0
    b.enviar({ tipo: 'reportar', de: 2, a: 4, r: 0, nota: 'lo que contó' }) // texto libre: descartado
    b.enviar({ tipo: 'reportar', de: 2, a: 4, r: 0 })
    b.enviar({ tipo: 'reportar', de: 2, a: 4, r: 0 }) // la misma persona no suma dos veces
    c.enviar({ tipo: 'reportar', de: 3, a: 4, r: 2 })
    c.enviar({ tipo: 'reportar', de: 3, a: 99, r: 2 }) // alguien que no está en la sala: se ignora
    d.enviar({ tipo: 'reporte', a: 2, r: 0, n: 30 }) // nadie puede fabricar el aviso del relé
    await esperar()
    expect(a.recibidos.filter((m) => m.tipo === 'reporte').at(-1)).toEqual({ tipo: 'reporte', a: 4, r: 2, n: 2 })
    for (const m of a.recibidos) expect(Object.keys(m)).not.toContain('de') // no dice quién reportó
    for (const x of [b, c, d]) expect(x.recibidos).toEqual([])
    ;[a, b, c, d].forEach((x) => x.ws.close())
  })
})

describe('sincronización ordenada sin duplicados (RNF-21)', () => {
  it('desconectar, encolar 3, reconectar → llegan en orden y una sola vez aunque se reenvíen', async () => {
    const codigo = generarCodigo()
    const a = cliente(codigo, true); await a.listo
    a.enviar({ tipo: 'hola', de: 1, creador: 1 })
    let b = cliente(codigo); await b.listo
    b.enviar({ tipo: 'hola', de: 2, creador: 0, s: 1 })
    await esperar()
    b.ws.close() // se cae la red
    await esperar()
    expect(a.recibidos.at(-1)).toEqual({ tipo: 'adios', de: 2 })
    a.recibidos.length = 0
    const cola = [
      { tipo: 'clima', de: 2, c: 2, v: -0.4, s: 2 },
      { tipo: 'clima', de: 2, c: 4, v: -0.2, s: 3 },
      { tipo: 'retirar', de: 2, s: 4 },
    ]
    b = cliente(codigo); await b.listo // vuelve la red
    for (const m of cola) b.enviar(m)
    for (const m of cola) b.enviar(m) // reenvío (no supo si salieron)
    b.enviar({ tipo: 'clima', de: 2, c: 0, v: 0.7, s: 1 }) // uno viejo que llega tarde
    await esperar()
    expect(a.recibidos).toEqual(cola)
    a.ws.close(); b.ws.close()
  })

  it('la creadora que se reconecta con su clave recupera el rol; sin la clave nadie lo toma', async () => {
    const codigo = generarCodigo()
    const clave = 'ab'.repeat(16)
    let a = cliente(codigo, true, `&clave=${clave}`); await a.listo
    a.enviar({ tipo: 'hola', de: 1, creador: 1 })
    const b = cliente(codigo); await b.listo
    b.enviar({ tipo: 'hola', de: 2, creador: 0 })
    await esperar()
    a.ws.close()
    const intruso = cliente(codigo, true, '&clave=' + 'cd'.repeat(16)); await intruso.listo
    intruso.enviar({ tipo: 'hola', de: 3, creador: 1 })
    intruso.enviar({ tipo: 'cerrar', de: 3 })
    await esperar()
    expect(b.cierre).toBeNull()
    a = cliente(codigo, false, `&clave=${clave}`); await a.listo
    a.enviar({ tipo: 'hola', de: 1, creador: 0 })
    await esperar()
    expect(b.recibidos.at(-1)).toEqual({ tipo: 'hola', de: 1, creador: 1 })
    a.enviar({ tipo: 'cerrar', de: 1 })
    await esperar()
    expect(b.cierre).toBe('cerrada')
  })

  it('la sala real reconecta sola y la cola sale en orden al volver la red', async () => {
    const codigo = generarCodigo()
    const url = `ws://localhost:${PUERTO}`
    const sockets = []
    class WSEspia extends globalThis.WebSocket {
      constructor(...args) { super(...args); sockets.push(this) }
    }
    const opciones = { esperaMs: 60_000, WS: WSEspia }
    const a = { estado: null }
    const salaA = crearSala({ codigo, creador: true, almacen: null, alCambio: (e) => { a.estado = e },
      crearTransporte: (op) => transporteServidor(codigo, url, { ...op, ...opciones }) })
    await esperar(150)
    const b = { estado: null }
    let transporteB
    const salaB = crearSala({ codigo, almacen: null, alCambio: (e) => { b.estado = e },
      crearTransporte: (op) => (transporteB = transporteServidor(codigo, url, { ...op, ...opciones })) })
    const espia = cliente(codigo); await espia.listo
    espia.enviar({ tipo: 'hola', de: 77, creador: 0 })
    await esperar(150)
    expect(a.estado.otros.map((p) => p.id)).toContain(b.estado.yo.id)

    sockets.at(-1).close() // el socket de B se cae
    await esperar(150)
    expect(b.estado.conexion).toBe('sin conexión')
    espia.recibidos.length = 0
    salaB.compartir('lluvia')
    salaB.compartir('niebla')
    salaB.compartir('soleado')
    expect(b.estado.pendientes).toBe(3)

    transporteB.reconectar() // vuelve la red
    await esperar(200)
    expect(b.estado.conexion).toBe('conectada')
    expect(b.estado.pendientes).toBe(0)
    const climasDeB = espia.recibidos.filter((m) => m.de === b.estado.yo.id && m.tipo === 'clima').map((m) => CLIMAS[m.c])
    expect(climasDeB).toEqual(['lluvia', 'niebla', 'soleado'])
    expect(a.estado.otros.find((p) => p.id === b.estado.yo.id).clima).toBe('soleado')
    salaB.salir(); salaA.cerrar(); espia.ws.close()
  })
})

describe('aislamiento y sin acceso a diarios (RNF-15, HU-13 Esc. 2)', () => {
  it('pedir el historial de alguien al relé responde 403', async () => {
    for (const ruta of ['/historial?de=2', '/diario/2', '/']) {
      const r = await fetch(`http://localhost:${PUERTO}${ruta}`)
      expect(r.status).toBe(403)
    }
  })

  it('un socket de otra sala no lee nada de esta, y sin código válido no entra', async () => {
    const x = generarCodigo()
    const y = generarCodigo()
    const a = cliente(x, true); await a.listo
    const b = cliente(x); await b.listo
    const intrusa = cliente(y, true); await intrusa.listo
    a.enviar({ tipo: 'hola', de: 1, creador: 1 })
    b.enviar({ tipo: 'clima', de: 2, c: 2, v: -0.4 })
    intrusa.enviar({ tipo: 'hola', de: 2, creador: 1 }) // intenta pasar por alguien de la otra sala
    intrusa.enviar({ tipo: 'cerrar', de: 2 })
    await esperar()
    expect(intrusa.recibidos).toEqual([])
    expect(a.recibidos).toEqual([{ tipo: 'clima', de: 2, c: 2, v: -0.4 }])
    expect(b.cierre).toBeNull()
    const sinCodigo = cliente('../../diarios')
    await esperar(150)
    expect(sinCodigo.cierre).toBe('código inválido')
    ;[a, b, intrusa].forEach((c) => c.ws.close())
  })
})
