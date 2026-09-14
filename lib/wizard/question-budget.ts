// Techo del diagnóstico gratuito. Cuenta grupos de pregunta visibles; los
// campos condicionales de detalle, como "Otro", no abren otra pregunta.
export const MAX_DIAGNOSTICO_QUESTIONS = 22

// Paso 1: nombre, industria, tamaño, dolores, sitio web y herramientas.
// Paso 2: correo. Cierre del paso 3: presupuesto y urgencia.
export const BASE_DIAGNOSTICO_QUESTIONS = 9

// Hasta cuatro ramas de dos campos cada una.
export const MAX_BRANCH_QUESTIONS = 8

// Dos rondas adaptativas: tres preguntas en la primera y dos en la segunda.
export const MAX_ADAPTIVE_QUESTIONS_BY_ROUND = {
  1: 3,
  2: 2,
} as const

export const MAX_ADAPTIVE_QUESTIONS =
  MAX_ADAPTIVE_QUESTIONS_BY_ROUND[1] + MAX_ADAPTIVE_QUESTIONS_BY_ROUND[2]

if (BASE_DIAGNOSTICO_QUESTIONS + MAX_BRANCH_QUESTIONS + MAX_ADAPTIVE_QUESTIONS !== MAX_DIAGNOSTICO_QUESTIONS) {
  throw new Error("El presupuesto de preguntas del diagnóstico debe sumar el límite máximo")
}
