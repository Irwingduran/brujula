import { cookies } from "next/headers"

export const DIAGNOSIS_EXTENSION_ACCESS_COOKIE = "dx_access"
const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60

/**
 * La cookie contiene una capacidad opaca de resultado, no un Lead ID.
 * Se limita a las APIs de extensión y no es legible desde JavaScript.
 */
export async function setDiagnosisExtensionAccessCookie(token: string) {
  const store = await cookies()
  store.set(DIAGNOSIS_EXTENSION_ACCESS_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/diagnosis-extension",
    maxAge: THIRTY_DAYS_SECONDS,
  })
}

export async function getDiagnosisExtensionAccessToken() {
  const store = await cookies()
  return store.get(DIAGNOSIS_EXTENSION_ACCESS_COOKIE)?.value ?? null
}
