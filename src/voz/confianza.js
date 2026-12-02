// RF-07 · HU-03 Esc. 2: si el dictado no se entendió bien, la persona revisa el texto antes de seguir.
// Lógica pura (sin navegador) para poder probarla sola.
export const UMBRAL_CONFIANZA = 0.75

// Confianza media de los resultados finales de la Web Speech API. Los parciales no cuentan, y una
// confianza 0 o ausente es «no se sabe» (varios navegadores la devuelven así). Sin datos: null.
export function confianzaMedia(resultados) {
  const valores = Array.from(resultados ?? [])
    .filter((r) => r?.isFinal)
    .map((r) => r[0]?.confidence)
    .filter((c) => typeof c === 'number' && c > 0 && c <= 1)
  if (!valores.length) return null
  return valores.reduce((a, b) => a + b, 0) / valores.length
}

// Al seguir hablando sobre un relato anterior manda la parte menos segura; lo que no se sabe no pesa.
export function combinarConfianza(previa, nueva) {
  if (previa == null) return nueva ?? null
  if (nueva == null) return previa
  return Math.min(previa, nueva)
}

// ¿Hay que pedir revisión? Solo si se sabe la confianza y es menor al umbral (no se sabe: no se obliga).
export function necesitaRevision(confianza, umbral = UMBRAL_CONFIANZA) {
  return typeof confianza === 'number' && confianza > 0 && confianza < umbral
}
