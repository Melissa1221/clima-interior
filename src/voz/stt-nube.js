// Dictado con respaldo en la nube (RF-05, RF-18). Usa el dictado del navegador; si no llega a su servicio
// (error 'network') o el navegador no tiene dictado, graba el audio y lo transcribe /api/transcribir (Whisper).
// Solo con permiso de transcribir en internet (local: false): sin él, el error llega tal cual a la interfaz.
import { sttWeb } from './proveedores.js'

const URL_TRANSCRIBIR = import.meta.env?.VITE_TRANSCRIBIR_URL || '/api/transcribir'
const ventana = () => (typeof window === 'undefined' ? {} : window)
const puedeGrabar = (w = ventana()) => Boolean(w.navigator?.mediaDevices?.getUserMedia && w.MediaRecorder)
// Samsung Internet expone el dictado pero la pestaña se cae al usarlo: ahí se graba y transcribe el servidor
export const esSamsung = (w = ventana()) => /SamsungBrowser/i.test(w.navigator?.userAgent ?? '')
const dictadoWeb = (web, w) => web.disponible(w) && !esSamsung(w)

export function crearSttNube({ web = sttWeb, pedir = (...a) => fetch(...a), w = ventana() } = {}) {
  return {
    nombre: 'nube',
    disponible: () => dictadoWeb(web, w) || (esSamsung(w) && puedeGrabar(w)),
    local: () => web.local(w),
    crearGrabacion(opciones) {
      const { alTexto, alError, alTerminar, local = false } = opciones
      let activo = null // 'web' | 'grabadora'
      let rec = null
      let grabadora = null
      let flujo = null
      let partes = []
      let cancelado = false

      const grabar = async () => {
        activo = 'grabadora'
        try {
          flujo = await w.navigator.mediaDevices.getUserMedia({ audio: true })
        } catch (e) {
          alError?.(e?.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture')
          return
        }
        if (cancelado) { flujo.getTracks().forEach((t) => t.stop()); return }
        grabadora = new w.MediaRecorder(flujo)
        partes = []
        grabadora.ondataavailable = (e) => { if (e.data?.size) partes.push(e.data) }
        grabadora.onstop = async () => {
          flujo.getTracks().forEach((t) => t.stop())
          if (cancelado) return
          const blob = new Blob(partes, { type: grabadora.mimeType || 'audio/webm' })
          try {
            const r = await pedir(URL_TRANSCRIBIR, { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob })
            if (!r.ok) throw new Error(`HTTP ${r.status}`)
            const { texto } = await r.json()
            if (texto) alTexto?.(texto, null)
            alTerminar?.(texto || '')
          } catch {
            alError?.('network')
          }
        }
        grabadora.start()
      }

      const usarWeb = () => {
        activo = 'web'
        rec = web.crearGrabacion({
          ...opciones,
          alError: (e) => {
            // sin servicio de dictado del navegador: seguimos grabando con la nube, si hay permiso
            if (e === 'network' && !local && puedeGrabar(w) && !cancelado) { rec = null; grabar(); return }
            alError?.(e)
          },
          alTerminar: (t) => { if (activo === 'web') alTerminar?.(t) },
        }, w)
        rec.start()
      }

      return {
        start() {
          if (dictadoWeb(web, w)) usarWeb()
          else if (!local && puedeGrabar(w)) grabar()
          else alError?.('service-not-allowed')
        },
        stop() {
          if (activo === 'grabadora') { if (grabadora?.state === 'recording') grabadora.stop() }
          else rec?.stop()
        },
        abort() {
          cancelado = true
          rec?.abort?.()
          if (grabadora?.state === 'recording') grabadora.stop()
          flujo?.getTracks().forEach((t) => t.stop())
        },
      }
    },
  }
}

export const sttNube = crearSttNube()
