// Paisaje del día como fondo de pantalla (RF-44, HU-32). Solo cuando la persona lo pide con el botón: la app
// nunca genera imágenes por su cuenta. La imagen lleva solo el paisaje (cielo, lomas y amancaes): ningún texto
// del diario, ni fecha, ni emociones.
import { CIELOS, floresInicio, gotasDeLluvia, lomas } from './dibujo.js'

export const FONDO_POR_DEFECTO = { ancho: 1080, alto: 2340 } // un celular típico (19,5:9)
const MAX_ALTO = 3200

// Tamaño de la pantalla del teléfono en píxeles reales, en vertical. Sin datos útiles: 1080 × 2340.
export function tamanoDeFondo(pantalla = globalThis.screen, dpr = globalThis.devicePixelRatio ?? 1) {
  const w = pantalla?.width
  const h = pantalla?.height
  if (!w || !h) return FONDO_POR_DEFECTO
  let ancho = Math.round(Math.min(w, h) * dpr)
  let alto = Math.round(Math.max(w, h) * dpr)
  if (ancho < 320 || alto / ancho < 1.3) return FONDO_POR_DEFECTO // pantallas de escritorio: se usa la de un celular
  if (alto > MAX_ALTO) { ancho = Math.round(ancho * MAX_ALTO / alto); alto = MAX_ALTO }
  return { ancho, alto }
}

// El paisaje del clima como SVG del tamaño pedido. tono: velo de la paleta aprendida (RF-22) o null.
export function svgDeFondo(clima, { ancho = FONDO_POR_DEFECTO.ancho, alto = FONDO_POR_DEFECTO.alto, tono = null } = {}) {
  const cielo = CIELOS[clima] ? clima : 'nublado'
  const H = Math.round((375 * alto) / ancho)
  const hy = Math.round(H * 0.6)
  let cuerpo = lomas({ hy, cielo, brillo: cielo === 'tormenta' ? null : [300, Math.round(hy * 0.4)], H, p: 'f', tono, extra: floresInicio(hy) })
  if (cielo === 'lluvia' || cielo === 'tormenta') cuerpo += gotasDeLluvia(hy - 20)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 375 ${H}" preserveAspectRatio="xMidYMax slice">${cuerpo}</svg>`
}

// SVG → PNG con un canvas (en el navegador)
export async function pngDeSvg(svg, { ancho, alto }) {
  const img = new Image()
  await new Promise((listo, fallo) => {
    img.onload = listo
    img.onerror = () => fallo(new Error('no se pudo dibujar el paisaje'))
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  lienzo.getContext('2d').drawImage(img, 0, 0, ancho, alto)
  return new Promise((listo, fallo) => lienzo.toBlob((b) => (b ? listo(b) : fallo(new Error('sin imagen'))), 'image/png'))
}

export const nombreDeFondo = (fecha) => `clima-interior-fondo-${fecha}.png`

// Crea el PNG y lo comparte (en el celular: «Fondo de pantalla» o «Guardar imagen») o, si no se puede, lo descarga.
// Devuelve 'compartido', 'descargado' o 'cancelado'.
export async function guardarComoFondo({ clima, fecha, tono = null }) {
  const tam = tamanoDeFondo()
  const png = await pngDeSvg(svgDeFondo(clima, { ...tam, tono }), tam)
  const archivo = new File([png], nombreDeFondo(fecha), { type: 'image/png' })
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: 'Mi clima de hoy' })
      return 'compartido'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado'
      // si compartir falla por otra razón, se descarga
    }
  }
  const url = URL.createObjectURL(archivo)
  const a = Object.assign(document.createElement('a'), { href: url, download: archivo.name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'descargado'
}
