import { cookies } from "next/headers"

/**
 * Nombre y utilidades de la cookie que identifica una `WizardSession`
 * (DATA-011). La cookie es la credencial de la sesión: `httpOnly` para que
 * JavaScript de página no pueda leerla ni exponerla, y nunca viaja como
 * parámetro de request ni en el cuerpo de una respuesta.
 */
export const WIZARD_SESSION_COOKIE = "wz_session"

const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60

export async function setWizardSessionCookie(sessionId: string) {
  const store = await cookies()
  store.set(WIZARD_SESSION_COOKIE, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: THIRTY_DAYS_SECONDS,
  })
}

export async function getWizardSessionId(): Promise<string | null> {
  const store = await cookies()
  return store.get(WIZARD_SESSION_COOKIE)?.value ?? null
}

export async function clearWizardSessionCookie() {
  const store = await cookies()
  store.delete(WIZARD_SESSION_COOKIE)
}
