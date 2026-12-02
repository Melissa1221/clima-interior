// Demo de 30 días (RF-39, RNF-30, HU-26). Quien evalúa puede cambiar el clima de un día de ejemplo; los cambios
// se guardan aparte de su diario y «Restablecer la demo» los borra: vuelve el estado inicial y su diario no cambia.
export const CLAVE_DEMO = 'clima-interior:demo'

export function leerCambiosDemo() {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE_DEMO))
    return c && typeof c === 'object' && !Array.isArray(c) ? c : {}
  } catch {
    return {}
  }
}

// Cambia el clima de un registro de ejemplo (por su id). Volver al clima original deshace el cambio.
export function cambiarClimaDemo(cambios, registro, clima, original = registro.clima) {
  const { [registro.id]: _, ...resto } = cambios
  const nuevos = clima === original ? resto : { ...resto, [registro.id]: { clima } }
  if (Object.keys(nuevos).length) localStorage.setItem(CLAVE_DEMO, JSON.stringify(nuevos))
  else localStorage.removeItem(CLAVE_DEMO)
  return nuevos
}

export function restablecerDemo() {
  localStorage.removeItem(CLAVE_DEMO)
  return {}
}

// Los registros de ejemplo con los cambios encima (sin tocar los originales)
export const conCambios = (registros, cambios) =>
  registros.map((r) => (cambios[r.id] ? { ...r, ...cambios[r.id] } : r))

export const hayCambios = (cambios) => Object.keys(cambios).length > 0
