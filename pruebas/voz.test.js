// RF-18: STT y TTS intercambiables detrás de un contrato · RF-09: subtítulos sincronizados con la voz
import { describe, it, expect, vi, afterEach } from 'vitest'
import { validarGrabacion, validarSTT, validarTTS } from '../src/voz/contrato.js'
import { STT, TTS, crearSttSimulado, crearTtsSimulado, sttWeb, ttsWeb } from '../src/voz/proveedores.js'
import { sttActivo, ttsActivo } from '../src/voz/index.js'
import { crearSeguidor, horario, indiceEnCaracter, indiceEstimado, palabrasDe } from '../src/voz/subtitulos.js'

afterEach(() => vi.useRealTimers())

describe('contrato de voz (RF-18)', () => {
  it('todos los proveedores cumplen el contrato', () => {
    for (const p of Object.values(STT)) expect(validarSTT(p), p.nombre).toBe(true)
    for (const p of Object.values(TTS)) expect(validarTTS(p), p.nombre).toBe(true)
  })
  it('rechaza objetos que no lo cumplen', () => {
    expect(validarSTT({ nombre: 'x', disponible() {} })).toBe(false)
    expect(validarTTS(null)).toBe(false)
  })
  it('el proveedor se elige por configuración, con voz natural (y respaldo Web Speech) por defecto', () => {
    expect(sttActivo({}).nombre).toBe('nube')
    expect(ttsActivo({}).nombre).toBe('nube')
    expect(sttActivo({ VITE_STT_PROVIDER: 'simulado' }).nombre).toBe('simulado')
    expect(ttsActivo({ VITE_TTS_PROVIDER: 'simulado' }).nombre).toBe('simulado')
    expect(sttActivo({ VITE_STT_PROVIDER: 'no-existe' }).nombre).toBe('nube')
  })
})

describe('STT simulado', () => {
  it('«escucha» el texto configurado sin micrófono y devuelve lo dicho al terminar', async () => {
    vi.useFakeTimers()
    const alTexto = vi.fn()
    const alTerminar = vi.fn()
    const g = crearSttSimulado({ texto: 'hoy fue un día largo' }).crearGrabacion({ alTexto, alError: vi.fn(), alTerminar })
    expect(validarGrabacion(g)).toBe(true)
    g.start()
    await vi.advanceTimersByTimeAsync(400)
    expect(alTexto).toHaveBeenCalledWith('hoy fue un día largo', null)
    g.stop()
    await vi.advanceTimersByTimeAsync(10)
    expect(alTerminar).toHaveBeenCalledWith('hoy fue un día largo')
  })
  it('abort no llama a nadie', async () => {
    vi.useFakeTimers()
    const alTexto = vi.fn()
    const g = crearSttSimulado().crearGrabacion({ alTexto, alError: vi.fn(), alTerminar: vi.fn() })
    g.start(); g.abort()
    await vi.advanceTimersByTimeAsync(1000)
    expect(alTexto).not.toHaveBeenCalled()
  })
})

describe('STT Web Speech', () => {
  class SR { start() {} stop() {} abort() {} }
  it('detecta el dictado y si transcribe en el dispositivo', () => {
    expect(sttWeb.disponible({})).toBe(false)
    expect(sttWeb.disponible({ webkitSpeechRecognition: SR })).toBe(true)
    expect(sttWeb.local({ webkitSpeechRecognition: SR })).toBe(false)
    class Local extends SR {}
    Local.prototype.processLocally = false
    expect(sttWeb.local({ SpeechRecognition: Local })).toBe(true)
  })
  it('pasa el texto y la confianza de los resultados finales', () => {
    const alTexto = vi.fn()
    const rec = sttWeb.crearGrabacion({ alTexto, alError: vi.fn(), alTerminar: vi.fn() }, { SpeechRecognition: SR })
    expect(rec.lang).toBe('es-PE')
    const r = [{ transcript: 'hola', confidence: 0.9 }]
    r.isFinal = true
    rec.onresult({ results: [r] })
    expect(alTexto).toHaveBeenCalledWith('hola', 0.9)
  })
})

describe('subtítulos (RF-09)', () => {
  const texto = 'Gracias por contarlo. Ponerle nombre ya es un paso.'
  it('separa las palabras con su posición', () => {
    const p = palabrasDe(texto)
    expect(p.map((x) => x.texto)).toEqual(['Gracias', 'por', 'contarlo.', 'Ponerle', 'nombre', 'ya', 'es', 'un', 'paso.'])
    expect(texto.slice(p[3].inicio, p[3].fin)).toBe('Ponerle')
  })
  it('ubica la palabra de un aviso onboundary por su carácter', () => {
    const p = palabrasDe(texto)
    expect(indiceEnCaracter(p, 0)).toBe(0)
    expect(indiceEnCaracter(p, texto.indexOf('nombre'))).toBe(4)
    expect(indiceEnCaracter(p, 999)).toBe(8)
  })
  it('estima el avance: más tiempo, palabra más adelante, y las pausas de puntuación cuentan', () => {
    const plan = horario(palabrasDe(texto))
    expect(indiceEstimado(plan, 0)).toBe(0)
    expect(indiceEstimado(plan, plan.total / 2)).toBeGreaterThan(2)
    expect(indiceEstimado(plan, plan.total + 1)).toBe(-1)
    // «contarlo.» termina en punto: la palabra siguiente espera más que tras «por»
    const [, a, b, c] = plan.inicios
    expect(c - b).toBeGreaterThan(b - a)
    // 9 palabras a ~165 por minuto: unos 3 a 5 segundos
    expect(plan.total).toBeGreaterThan(2500)
    expect(plan.total).toBeLessThan(6000)
  })
  it('sin onboundary sigue la estimación; con onboundary confía en el motor', () => {
    let t = 0
    const tareas = []
    const reloj = { ahora: () => t, cada: (fn) => tareas.push(fn) - 1, parar: (id) => { tareas[id] = null } }
    const vistas = []
    const s = crearSeguidor(texto, { alPalabra: (i) => vistas.push(i), reloj })
    s.empezar()
    t = 2000; tareas.forEach((f) => f?.())
    expect(vistas.at(-1)).toBeGreaterThan(0)
    s.limite(texto.indexOf(' es ') + 1)
    t = 100000; tareas.forEach((f) => f?.()) // la estimación ya no manda
    expect(vistas.at(-1)).toBe(6)
    s.terminar()
    expect(vistas.at(-1)).toBe(-1)
  })
})

describe('TTS Web Speech con subtítulos', () => {
  function ventanaFalsa({ limites = true } = {}) {
    const dichas = []
    class U { constructor(t) { this.text = t } }
    const speechSynthesis = {
      cancel: vi.fn(),
      speak(u) {
        dichas.push(u)
        u.onstart?.()
        if (limites) for (const m of u.text.matchAll(/\S+/g)) u.onboundary?.({ name: 'word', charIndex: m.index })
        u.onend?.()
      },
    }
    return { w: { speechSynthesis, SpeechSynthesisUtterance: U }, dichas }
  }
  it('lee en es-PE y avisa cada palabra en orden, y al final limpia el subtítulo', () => {
    const { w, dichas } = ventanaFalsa()
    const palabras = []
    const alTerminar = vi.fn()
    ttsWeb.decir('Tu día quedó guardado.', { alPalabra: (i) => palabras.push(i), alTerminar }, w)
    expect(dichas[0].lang).toBe('es-PE')
    expect(palabras).toEqual([0, 1, 2, 3, -1])
    expect(alTerminar).toHaveBeenCalledOnce()
  })
  it('si el navegador no tiene TTS, termina enseguida (el texto ya está escrito)', () => {
    const alTerminar = vi.fn()
    ttsWeb.decir('Hola', { alTerminar }, {})
    expect(alTerminar).toHaveBeenCalledOnce()
  })
})

describe('TTS simulado', () => {
  it('sin audio, el subtítulo recorre todas las palabras y termina solo', async () => {
    vi.useFakeTimers()
    const vistas = []
    const alTerminar = vi.fn()
    crearTtsSimulado().decir('uno dos tres', { alPalabra: (i) => vistas.push(i), alTerminar })
    await vi.advanceTimersByTimeAsync(5000)
    expect(vistas[0]).toBe(0)
    expect(vistas).toContain(2)
    expect(vistas.at(-1)).toBe(-1)
    expect(alTerminar).toHaveBeenCalledOnce()
  })
  it('callar corta la lectura', () => {
    const alTerminar = vi.fn()
    const tts = crearTtsSimulado()
    tts.decir('uno dos tres cuatro', { alTerminar })
    tts.callar()
    tts.callar()
    expect(alTerminar).toHaveBeenCalledOnce()
  })
})
