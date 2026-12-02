import { describe, it, expect } from 'vitest'
import {
  validarMensaje, generarCodigo, codigoValido, normalizarCodigo, climaColectivo, mensajeDeClima, MOTIVOS, CLIMAS,
} from '../src/salas/mensaje.js'
import { transporteLocal, transporteServidor, urlDeSalas } from '../src/salas/transporte.js'
import { crearCola, crearFiltroDuplicados, leerCola } from '../src/salas/cola.js'
import { crearSala } from '../src/salas/sala.js'

const esperar = (ms = 30) => new Promise((r) => setTimeout(r, ms))

describe('esquema de mensajes (RNF-13)', () => {
  it('acepta un clima numérico', () => expect(validarMensaje(mensajeDeClima(7, 'lluvia'))).toBe(true))
  it('HU-12 Esc. 3: rechaza texto libre', () => {
    expect(validarMensaje({ tipo: 'clima', de: 7, c: 2, v: -0.4, nota: 'hoy lloré' })).toBe(false)
    expect(validarMensaje({ tipo: 'clima', de: 7, c: 'lluvia', v: -0.4 })).toBe(false)
    expect(validarMensaje({ tipo: 'clima', de: 'Ana', c: 2, v: -0.4 })).toBe(false)
    expect(validarMensaje({ tipo: 'chat', de: 7 })).toBe(false)
  })
  it('rechaza valores fuera de rango', () => {
    expect(validarMensaje({ tipo: 'clima', de: 7, c: 9, v: 0 })).toBe(false)
    expect(validarMensaje({ tipo: 'clima', de: 7, c: 1, v: 3 })).toBe(false)
  })
})

describe('código de sala (RNF-14)', () => {
  it('tiene 8 caracteres en base32 (fácil de dictar) y no se repite', () => {
    const codigos = new Set(Array.from({ length: 200 }, generarCodigo))
    expect(codigos.size).toBe(200)
    for (const c of codigos) expect(codigoValido(c)).toBe(true)
    expect([...codigos][0]).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/)
    expect([...codigos][0].replace(/-/g, '')).toHaveLength(8)
  })
  it('acepta el código escrito en minúsculas y sin guiones', () => {
    const c = generarCodigo()
    expect(normalizarCodigo(c.toLowerCase().replace(/-/g, ' '))).toBe(c)
  })
})

describe('clima colectivo (RF-28)', () => {
  it('combina cinco climas', () => {
    const r = climaColectivo(['soleado', 'nublado', 'lluvia', 'niebla', 'soleado'])
    expect(r.clima).toBe('nublado')
    expect(r.cuenta.soleado).toBe(2)
  })
  it('sala vacía no tiene clima', () => expect(climaColectivo([])).toBeNull())
})

describe('sala entre participantes', () => {
  function unir(codigo, creador) {
    const ultimo = { estado: null }
    const sala = crearSala({ codigo, creador, almacen: null, transporte: transporteLocal(codigo), alCambio: (e) => { ultimo.estado = e } })
    return { sala, ultimo }
  }

  it('HU-12: quien entra tarde ve el clima de los demás, y retirar lo borra', async () => {
    const codigo = generarCodigo()
    const a = unir(codigo, true)
    await esperar()
    a.sala.compartir('lluvia')
    const b = unir(codigo, false)
    await esperar()
    expect(b.ultimo.estado.otros.map((p) => p.clima)).toEqual(['lluvia'])
    expect(b.ultimo.estado.colectivo.clima).toBe('lluvia')
    a.sala.retirar()
    await esperar()
    expect(b.ultimo.estado.otros[0].clima).toBeNull()
    a.sala.salir(); b.sala.salir()
  })

  it('HU-13: el creador expulsa y cierra; un invitado no puede', async () => {
    const codigo = generarCodigo()
    const a = unir(codigo, true)
    const b = unir(codigo, false)
    const c = unir(codigo, false)
    await esperar()
    b.sala.expulsar(a.ultimo.estado.yo.id) // un invitado no tiene permiso
    await esperar()
    expect(a.ultimo.estado.fin).toBeNull()
    a.sala.expulsar(b.ultimo.estado.yo.id)
    await esperar()
    expect(b.ultimo.estado.fin).toBe('expulsado')
    expect(c.ultimo.estado.otros).toHaveLength(1)
    a.sala.cerrar()
    await esperar()
    expect(c.ultimo.estado.fin).toBe('cerrada')
  })

  it('salas distintas no se ven', async () => {
    const a = unir(generarCodigo(), true)
    const b = unir(generarCodigo(), false)
    await esperar()
    expect(a.ultimo.estado.otros).toHaveLength(0)
    expect(b.ultimo.estado.otros).toHaveLength(0)
    a.sala.salir(); b.sala.salir()
  })
})

describe('modo de las salas (A6)', () => {
  it('sin VITE_SALAS_URL la sala es una demo local y la interfaz lo rotula', async () => {
    const { modoDeSalas } = await import('../src/salas/transporte.js')
    expect(modoDeSalas()).toBe('local')
  })
})

describe('reportar sin acceso a diarios (RF-29)', () => {
  function unir(codigo, creador) {
    const ultimo = { estado: null }
    const sala = crearSala({ codigo, creador, almacen: null, transporte: transporteLocal(codigo), alCambio: (e) => { ultimo.estado = e } })
    return { sala, ultimo }
  }

  it('el mensaje solo lleva a quién y un motivo de la lista cerrada', () => {
    expect(validarMensaje({ tipo: 'reportar', de: 7, a: 9, r: 0 })).toBe(true)
    expect(validarMensaje({ tipo: 'reportar', de: 7, a: 9, r: MOTIVOS.length })).toBe(false)
    expect(validarMensaje({ tipo: 'reportar', de: 7, a: 9, r: 'me insultó' })).toBe(false)
    expect(validarMensaje({ tipo: 'reportar', de: 7, a: 9, r: 1, nota: 'lo que escribió en su diario' })).toBe(false)
    expect(validarMensaje({ tipo: 'reportar', de: 7, a: 7, r: 1 })).toBe(false) // no a sí misma
    // lo que el relé manda a la creadora no dice quién reportó
    expect(validarMensaje({ tipo: 'reporte', a: 9, r: 1, n: 2 })).toBe(true)
    expect(validarMensaje({ tipo: 'reporte', de: 7, a: 9, r: 1, n: 2 })).toBe(false)
  })

  it('reportar oculta a la persona para quien reporta y la creadora recibe la cuenta de personas distintas', async () => {
    const codigo = generarCodigo()
    const a = unir(codigo, true)
    const b = unir(codigo, false)
    const c = unir(codigo, false)
    const d = unir(codigo, false)
    await esperar()
    const idD = d.ultimo.estado.yo.id
    b.sala.reportar(idD, 0)
    b.sala.reportar(idD, 0) // repetir no suma
    c.sala.reportar(idD, 2)
    await esperar()
    expect(b.ultimo.estado.otros.map((p) => p.id)).not.toContain(idD)
    expect(c.ultimo.estado.otros.map((p) => p.id)).not.toContain(idD)
    expect(a.ultimo.estado.otros.map((p) => p.id)).toContain(idD) // la creadora decide si sacarle
    expect(a.ultimo.estado.reportes).toEqual([{ id: idD, seudonimo: d.ultimo.estado.yo.seudonimo, motivo: 2, n: 2 }])
    expect(b.ultimo.estado.reportes).toEqual([]) // un invitado no ve reportes
    for (const s of [a, b, c, d]) s.sala.salir()
  })
})

// Red simulada: entrega a todos los conectados y, para probar duplicados, puede entregar cada mensaje dos veces
function redFalsa({ duplicar = false } = {}) {
  const nodos = new Set()
  const enviados = []
  return {
    enviados,
    nodo() {
      const n = { en: true, alMensaje: () => {}, alAbrir: () => {}, alEstado: () => {} }
      nodos.add(n)
      n.transporte = {
        tipo: 'servidor',
        conectado: () => n.en,
        enviar(m) {
          if (!n.en) return false
          enviados.push(m)
          for (const otro of nodos) if (otro !== n && otro.en) {
            otro.alMensaje(structuredClone(m))
            if (duplicar) otro.alMensaje(structuredClone(m))
          }
          return true
        },
        alMensaje: (cb) => { n.alMensaje = cb },
        alAbrir: (cb) => { n.alAbrir = cb },
        alEstado: (cb) => { n.alEstado = cb },
        alCerrar: () => {},
        reconectar: () => {},
        cerrar: () => nodos.delete(n),
      }
      n.desconectar = () => { n.en = false; n.alEstado('sin conexión') }
      n.reconectar = () => { n.en = true; n.alEstado('conectada'); n.alAbrir({ reconexion: true }) }
      return n
    },
  }
}

describe('cola de salida sin conexión (RF-20, RNF-21)', () => {
  it('numera cada mensaje y lo conserva hasta que sale, en orden', () => {
    const almacen = new Map()
    const mem = { getItem: (k) => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, v), removeItem: (k) => almacen.delete(k) }
    const cola = crearCola({ codigo: 'AAAA-BBBB', de: 5, almacen: mem })
    cola.encolar(mensajeDeClima(5, 'lluvia'))
    cola.encolar({ tipo: 'retirar', de: 5 })
    cola.vaciar(() => false) // sin red: no sale nada
    expect(cola.pendientes()).toBe(2)
    // persiste: otra instancia (la página recargada) la retoma igual
    expect(leerCola('AAAA-BBBB', mem).pendientes.map((m) => m.s)).toEqual([1, 2])
    const salieron = []
    cola.vaciar((m) => salieron.push(m))
    expect(salieron.map((m) => [m.tipo, m.s])).toEqual([['clima', 1], ['retirar', 2]])
    expect(cola.pendientes()).toBe(0)
    cola.borrar()
    expect(leerCola('AAAA-BBBB', mem)).toBeNull()
  })

  it('el filtro descarta lo repetido y lo que llega fuera de orden', () => {
    const nuevo = crearFiltroDuplicados()
    expect([1, 2, 2, 1, 3].map((s) => nuevo({ tipo: 'retirar', de: 9, s }))).toEqual([true, true, false, false, true])
    expect(nuevo({ tipo: 'retirar', de: 8, s: 1 })).toBe(true) // otro emisor lleva su propia cuenta
    expect(nuevo({ tipo: 'adios', de: 9 })).toBe(true) // los del relé no llevan secuencia
  })

  it('HU-11 Esc. 3: desconectar, encolar 3, reconectar → llegan en orden y una sola vez aunque se reenvíen', async () => {
    const red = redFalsa({ duplicar: true })
    const codigo = generarCodigo()
    const na = red.nodo()
    const nb = red.nodo()
    const a = { estado: null }
    const vistosPorA = []
    const salaA = crearSala({ codigo, creador: true, almacen: null, transporte: na.transporte, alCambio: (e) => { a.estado = e } })
    const recibir = na.alMensaje
    na.alMensaje = (m) => { if (m.de !== undefined && m.tipo === 'clima') vistosPorA.push(m); recibir(m) }
    const b = { estado: null }
    const salaB = crearSala({ codigo, almacen: null, transporte: nb.transporte, alCambio: (e) => { b.estado = e } })
    await esperar(5)
    expect(a.estado.otros).toHaveLength(1)

    nb.desconectar()
    salaB.compartir('lluvia')
    salaB.compartir('niebla')
    salaB.compartir('soleado')
    expect(b.estado.conexion).toBe('sin conexión')
    expect(b.estado.pendientes).toBe(3)
    expect(a.estado.otros[0].clima).toBeNull() // aún no llega nada

    nb.reconectar()
    expect(b.estado.pendientes).toBe(0)
    // la red entregó cada mensaje dos veces, pero la sala de A procesó cada clima una sola vez y en orden
    const procesados = vistosPorA.filter((m, i, xs) => xs.findIndex((x) => x.s === m.s) === i)
    expect(procesados.map((m) => m.c)).toEqual(['lluvia', 'niebla', 'soleado'].map((c) => CLIMAS.indexOf(c)))
    expect(vistosPorA).toHaveLength(6) // llegaron duplicados…
    expect(a.estado.otros[0].clima).toBe('soleado') // …y el estado final es el último, una sola vez
    const secuencias = red.enviados.filter((m) => m.de === b.estado.yo.id).map((m) => m.s)
    expect(secuencias).toEqual([...secuencias].sort((x, y) => x - y)) // salieron en orden
    expect(new Set(secuencias).size).toBe(secuencias.length) // y cada una una sola vez
    salaA.salir(); salaB.salir()
  })

  it('un mensaje repetido no se aplica dos veces (retirar y volver a compartir)', async () => {
    const red = redFalsa()
    const codigo = generarCodigo()
    const na = red.nodo()
    const nb = red.nodo()
    const a = { estado: null }
    crearSala({ codigo, creador: true, almacen: null, transporte: na.transporte, alCambio: (e) => { a.estado = e } })
    const salaB = crearSala({ codigo, almacen: null, transporte: nb.transporte })
    await esperar(5)
    salaB.compartir('lluvia')
    const viejo = red.enviados.at(-1)
    salaB.retirar()
    na.alMensaje(structuredClone(viejo)) // el clima viejo llega otra vez, tarde
    expect(a.estado.otros[0].clima).toBeNull()
  })
})

describe('TLS en producción (RNF-15)', () => {
  it('en una página https rechaza ws:// y solo acepta wss://', () => {
    expect(urlDeSalas('ws://relé.ejemplo:8787', 'https:')).toBeNull()
    expect(urlDeSalas('wss://salas.ejemplo', 'https:')).toBe('wss://salas.ejemplo')
    expect(urlDeSalas('http://salas.ejemplo', 'https:')).toBeNull()
    expect(urlDeSalas('ws://localhost:8787', 'http:')).toBe('ws://localhost:8787') // desarrollo local
    expect(urlDeSalas('', 'https:')).toBeNull() // sin relé: modo demo
  })
  it('el transporte se niega a abrir un ws:// inseguro desde https', () => {
    const lugar = globalThis.location
    globalThis.location = { protocol: 'https:' }
    try {
      expect(() => transporteServidor('AAAA-BBBB', 'ws://relé.ejemplo', { WS: class {} })).toThrow(/wss/)
    } finally {
      globalThis.location = lugar
    }
  })
})
