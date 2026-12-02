// Elige la voz de lectura (RF-09). Sin esto, si el equipo no tiene es-PE, el navegador toma cualquier voz en español,
// a veces una de juguete de macOS (Grandpa, Rocko…).

// Voces de juguete de macOS/iOS: suenan raras y asustan; nunca se eligen.
const VOCES_RARAS = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|good news|grandma|grandpa|jester|organ|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i
// Las que suenan naturales en español: voces de Google en Chrome y las mejoradas de Apple/Microsoft
const VOCES_BUENAS = /google|paulina|m[oó]nica|marisol|sabina|camila|dalia|natural|premium|enhanced|mejorada|online/i
const LATINO = /^es[-_](pe|419|mx|us|co|cl|ar)/i

export function elegirVoz(voces = []) {
  const puntaje = (v) => (VOCES_BUENAS.test(v.name) ? 4 : 0) + (LATINO.test(v.lang) ? 2 : 0) + (v.localService === false ? 1 : 0)
  return voces
    .filter((v) => /^es([-_]|$)/i.test(v.lang || '') && !VOCES_RARAS.test(v.name || ''))
    .sort((a, b) => puntaje(b) - puntaje(a))[0] ?? null
}

// Chrome carga las voces en diferido: pedirlas al importar hace que estén listas al primer «Escuchar»
if (typeof window !== 'undefined') window.speechSynthesis?.getVoices?.()

export function aplicarVoz(u, w) {
  u.lang = 'es-PE'
  u.rate = 0.95
  const voz = elegirVoz(w.speechSynthesis?.getVoices?.() ?? [])
  if (voz) { u.voice = voz; u.lang = voz.lang }
}
