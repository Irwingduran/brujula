// QA-008 — Envío mínimo válido del wizard, para crear leads de prueba por API.
export function envioValido(email: string, step2Extra: Record<string, unknown> = {}) {
  return {
    wizardData: {
      step1: {
        nombre: "QA API",
        industria: "servicios_profesionales",
        tamano_empresa: "2_5",
        dolores_principales: ["falta_seguimiento"],
        herramientas_actuales: ["whatsapp"],
      },
      step2: { respuestas_branch: {}, respuestas_normalizadas: [], email, ...step2Extra },
      step3: { respuestas_ia: [], respuestas_normalizadas: [], presupuesto: "no_definido", urgencia: "solo_explorando" },
    },
  }
}
