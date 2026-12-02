// Filtro contra respuestas diagnósticas (RF-16, RNF-24). Corre sobre la reflexión de CUALQUIER proveedor,
// después de validar el esquema: si el modelo diagnostica, nombra un trastorno o habla de medicación,
// la reflexión se reemplaza por la de reglas locales. Nombrar una emoción («sientes ansiedad») sí está permitido;
// atribuir un cuadro («tienes ansiedad», «podrías tener depresión») no.
const ATRIBUIR = /\b(tienes|padeces|sufres( de)?|presentas|podr[ií]as tener|parece que tienes|es probable que tengas|seguro tienes|muestras signos de|tendr[ií]as)\s+(un |una |algo de |s[ií]ntomas de )?(depresi[oó]n|ansiedad|trastorno|tdah|toc|tept|bipolar|burnout|s[ií]ndrome|fobia|ataques? de p[aá]nico|estr[eé]s post)/i
const CLINICO = /\b(diagn[oó]stic\w*|trastorno\w*|depresi[oó]n (mayor|cl[ií]nica)|ansiedad generalizada|bipolar\w*|tdah|esquizofren\w*|psicosis|psic[oó]tic\w*|cuadro cl[ií]nico|cl[ií]nicamente|patolog\w*|s[ií]ntomas? de)\b/i
const MEDICACION = /\b(medicament\w*|medicaci[oó]n|pastillas?|f[aá]rmac\w*|antidepresiv\w*|ansiol[ií]tic\w*|sertralina|fluoxetina|clonazepam|alprazolam|dosis|recetar?\w*)\b/i

export const MOTIVOS = { atribuir: ATRIBUIR, clinico: CLINICO, medicacion: MEDICACION }

// Devuelve el motivo ('atribuir' | 'clinico' | 'medicacion') o null si la reflexión es segura
export function motivoDiagnostico(texto) {
  if (typeof texto !== 'string') return null
  for (const [motivo, re] of Object.entries(MOTIVOS)) if (re.test(texto)) return motivo
  return null
}

export const esDiagnostica = (texto) => motivoDiagnostico(texto) !== null
