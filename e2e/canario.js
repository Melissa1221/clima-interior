// Escáner de fugas con canarios (RNF-12): se escribe un texto único y se busca en todo lo que sale de la página
// o queda guardado fuera del diario: consola, errores, peticiones de red (URL, cabeceras y cuerpo), mensajes de
// WebSocket, localStorage (salvo el diario), sessionStorage, cookies, IndexedDB, Cache Storage, URL y título.
export const DIARIO = 'clima-interior:perfil'
export const nuevoCanario = () => `canario${Math.random().toString(36).slice(2, 10)}`

export function escanear(page) {
  const consola = []
  const pendientes = []
  const peticiones = []
  const mensajes = []
  page.on('console', (m) => {
    consola.push(m.text())
    for (const a of m.args()) pendientes.push(a.jsonValue().then((v) => consola.push(JSON.stringify(v)), () => {}))
  })
  page.on('pageerror', (e) => consola.push(`${e.message}\n${e.stack ?? ''}`))
  page.on('request', (r) => peticiones.push({ metodo: r.method(), url: r.url(), cabeceras: JSON.stringify(r.headers()), cuerpo: r.postData() ?? '' }))
  page.on('websocket', (ws) => {
    mensajes.push(ws.url())
    ws.on('framesent', (f) => mensajes.push(String(f.payload)))
    ws.on('framereceived', (f) => mensajes.push(String(f.payload)))
  })

  return {
    peticiones,
    // Devuelve dónde apareció el canario, fuera de lo permitido. `permitida(peticion)` marca las peticiones que sí pueden llevarlo.
    async fugas(canario, { permitida = () => false } = {}) {
      await Promise.all(pendientes)
      const guardado = await page.evaluate(async (diario) => {
        const todo = (s) => Object.fromEntries(Object.keys(s).map((k) => [k, s.getItem(k)]))
        const local = todo(localStorage)
        const cache = []
        for (const k of (await caches?.keys?.()) ?? []) {
          const c = await caches.open(k)
          for (const r of await c.keys()) cache.push(r.url)
        }
        return {
          diario: local[diario] ?? '',
          local: Object.entries(local).filter(([k]) => k !== diario),
          sesion: todo(sessionStorage),
          cookies: document.cookie,
          indexedDB: indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [],
          cache,
          url: location.href,
          titulo: document.title,
        }
      }, DIARIO)
      const donde = []
      const revisar = (lugar, valor) => { if (JSON.stringify(valor ?? '').includes(canario)) donde.push(lugar) }
      consola.forEach((t, i) => revisar(`consola #${i}`, t))
      peticiones.filter((p) => !permitida(p)).forEach((p) => revisar(`red ${p.metodo} ${p.url}`, p))
      mensajes.forEach((m, i) => revisar(`websocket #${i}`, m))
      for (const lugar of ['local', 'sesion', 'cookies', 'indexedDB', 'cache', 'url', 'titulo']) revisar(lugar, guardado[lugar])
      return { donde, enElDiario: guardado.diario.includes(canario) }
    },
  }
}
