// RF-44 · HU-32: el paisaje del día como fondo de pantalla, sin ningún texto del diario
import { describe, it, expect } from 'vitest'
import { FONDO_POR_DEFECTO, nombreDeFondo, svgDeFondo, tamanoDeFondo } from '../src/mundo/fondo.js'
import { TONOS } from '../src/datos/paisaje.js'

describe('tamaño del fondo', () => {
  it('usa la pantalla del teléfono en píxeles reales y en vertical', () => {
    expect(tamanoDeFondo({ width: 412, height: 915 }, 2.625)).toEqual({ ancho: 1082, alto: 2402 })
    expect(tamanoDeFondo({ width: 915, height: 412 }, 1)).toEqual({ ancho: 412, alto: 915 })
  })
  it('en escritorio o sin datos usa el de un celular típico', () => {
    expect(tamanoDeFondo({ width: 1280, height: 1024 }, 1)).toEqual(FONDO_POR_DEFECTO)
    expect(tamanoDeFondo(undefined, 1)).toEqual(FONDO_POR_DEFECTO)
  })
  it('no pasa de 3200 px de alto', () => {
    const t = tamanoDeFondo({ width: 480, height: 1040 }, 4)
    expect(t.alto).toBe(3200)
    expect(t.ancho).toBeLessThan(1500)
  })
})

describe('svg del fondo', () => {
  it('es solo el paisaje: sin texto, del tamaño pedido', () => {
    const svg = svgDeFondo('soleado', { ancho: 1080, alto: 2340 })
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="1080" height="2340"/)
    expect(svg).not.toMatch(/<text|<foreignObject|<image/)
  })
  it('cada clima pinta su cielo y la lluvia lleva gotas', () => {
    expect(svgDeFondo('lluvia')).toContain('#7FA3BB')
    expect(svgDeFondo('lluvia')).toContain('fill="#fff"')
    expect(svgDeFondo('soleado')).not.toContain('d="M0 -6 C2 -2 4 1 4 3.2 A4 4 0 0 1 -4 3.2 C-4 1 -2 -2 0 -6Z" fill="#fff"')
    expect(svgDeFondo('no-existe')).toContain('#B4C2CF') // nublado
  })
  it('lleva la paleta aprendida si la hay (RF-22)', () => {
    expect(svgDeFondo('soleado', { tono: TONOS.calido })).toContain('mundo__tono')
  })
  it('el nombre del archivo no dice nada del diario', () => {
    expect(nombreDeFondo('2026-12-02')).toBe('clima-interior-fondo-2026-12-02.png')
  })
})
