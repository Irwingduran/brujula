/**
 * FORM-010 — Textos de privacidad que ve quien llena el wizard, versionados.
 *
 * La versión se guarda en `WizardSession` y `Lead` como constancia de lo que
 * vio cada persona al dar sus datos: la fecha del aviso publicado en
 * /privacidad, la promesa del paso 2 y la casilla de seguimiento. La UI toma
 * los textos de aquí, así que lo que se muestra y la versión que se guarda no
 * pueden separarse.
 *
 * Si cambia cualquiera de ellos (el aviso nuevo de FORM-011, o la casilla tras
 * revisarla el abogado), se agrega una versión nueva y `PRIVACIDAD_VERSION`
 * apunta a ella. Las anteriores no se editan ni se borran: son lo que vieron
 * los leads que llegaron con ellas.
 */
export const PRIVACIDAD_TEXTOS = {
  "2026-10-05": {
    // "Última actualización" del aviso publicado en /privacidad.
    avisoActualizado: "abril 2026",
    // Junto al nombre (paso 1) y al teléfono (solicitud de llamada).
    antesDelEnlace: "Cómo usamos tus datos:",
    // La misma promesa que la FAQ de la landing (lib/landing-content.ts).
    promesa:
      "Usamos tus datos para armar tu diagnóstico y, sólo si nos lo pides, para ayudarte después. No los vendemos.",
    casilla: "Sí, quiero que me ayuden después con mi plan.",
    casillaAyuda: "Si no la marcas, sólo recibes tu diagnóstico.",
  },
} as const

export type PrivacidadVersion = keyof typeof PRIVACIDAD_TEXTOS

export const PRIVACIDAD_VERSION: PrivacidadVersion = "2026-10-05"

export const TEXTOS_PRIVACIDAD = PRIVACIDAD_TEXTOS[PRIVACIDAD_VERSION]

/**
 * La versión que declara el navegador, sólo si existe en el registro. Una
 * página anterior a FORM-010 no manda ninguna y queda `null`: sin constancia.
 * Nunca rechaza la petición, porque la constancia no debe impedir el diagnóstico.
 */
export function versionPrivacidadConocida(valor: unknown): PrivacidadVersion | null {
  return typeof valor === "string" && Object.prototype.hasOwnProperty.call(PRIVACIDAD_TEXTOS, valor)
    ? (valor as PrivacidadVersion)
    : null
}
