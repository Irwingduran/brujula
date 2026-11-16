"use client"

import { useCallback, useRef } from "react"
import type { WizardData } from "@/lib/types"
import { PRIVACIDAD_VERSION } from "@/lib/privacidad"
import { loadOrigen } from "@/lib/origen"

/**
 * Espejo local + sincronización a `WizardSession` (DATA-011).
 *
 * Capa 3 del diseño: la UI lee del espejo en `localStorage` de forma
 * inmediata al montar, sin esperar red. El `PATCH` al servidor corre en
 * segundo plano y nunca bloquea la navegación del wizard — si falla, el
 * usuario sigue avanzando con normalidad y el siguiente cambio de paso
 * reintenta con el payload acumulado completo (no hay lógica de merge).
 *
 * La creación de la sesión de servidor (`POST /api/wizard-session`) ocurre
 * aparte, en el momento en que se captura el nombre — ver `wizard-shell.tsx`.
 */

const STORAGE_KEY = "wz_draft"

interface WizardDraft {
  pasoActual: number
  wizardData: WizardData
}

/**
 * Lectura standalone del borrador, para usarse como estado inicial
 * perezoso (`useState(() => ...)`) en vez de un `useEffect` con
 * `setState`: la lectura de `localStorage` es síncrona, así que no hay
 * nada que sincronizar con un sistema externo tras el montaje.
 */
export function loadWizardDraft(): WizardDraft | null {
  return readDraft()
}

function readDraft(): WizardDraft | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as WizardDraft
  } catch {
    return null
  }
}

function writeDraft(draft: WizardDraft) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
  } catch {
    // Cuota excedida o almacenamiento no disponible: el espejo es una
    // mejora de experiencia, no la fuente de verdad. Se ignora en silencio.
  }
}

function clearDraft() {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // No crítico.
  }
}

/**
 * Extrae nombre/correo de donde viven hoy en WizardData (FORM-005/DEC-004):
 * nombre en step1, email en step2. El teléfono no se extrae aquí — se
 * captura después, opcionalmente, fuera del wizard (ver DATA-012).
 */
function extractContact(wizardData: WizardData): { nombre?: string; email?: string } {
  return {
    nombre: wizardData.step1?.nombre,
    email: wizardData.step2?.email,
  }
}

export function useWizardDraft(initialServerSessionActive = false) {
  // Evita disparar un PATCH antes de que exista una sesión de servidor
  // (la sesión se crea al capturar el nombre, no al montar el wizard).
  // El valor inicial se recibe como argumento, no se escribe en el ref
  // durante el render del componente que usa este hook.
  const hasServerSession = useRef(initialServerSessionActive)

  const loadDraft = useCallback((): WizardDraft | null => {
    return readDraft()
  }, [])

  const clear = useCallback(() => {
    clearDraft()
    hasServerSession.current = false
  }, [])

  const markServerSessionActive = useCallback(() => {
    hasServerSession.current = true
  }, [])

  const saveProgress = useCallback(
    (pasoActual: number, wizardData: WizardData) => {
      // Espejo local: síncrono, nunca falla de forma visible para el usuario.
      writeDraft({ pasoActual, wizardData })

      // Sincronización a servidor: en segundo plano, no bloquea el flujo.
      if (!hasServerSession.current) return
      const { nombre, email } = extractContact(wizardData)
      // ?qa=1 en la URL: sesión de prueba, no encarga la visita por fuera.
      const qa = loadOrigen()?.qa === true

      fetch("/api/wizard-session", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paso_actual: pasoActual,
          payload: wizardData,
          ...(nombre ? { nombre } : {}),
          ...(email ? { email } : {}),
          ...(qa ? { qa } : {}),
        }),
      }).catch(() => {
        // Fallo silencioso: el espejo local conserva el progreso y el
        // siguiente cambio de paso reintenta con el estado completo.
      })
    },
    []
  )

  return { loadDraft, saveProgress, clear, markServerSessionActive }
}

/**
 * Crea la sesión de servidor. Se llama una sola vez, en el momento en que
 * el usuario proporciona el nombre (inicio del wizard). Idempotente en la
 * práctica: si ya existe cookie, el servidor la reutiliza vía el PATCH
 * subsecuente en vez de crear una segunda sesión.
 */
export async function createWizardSession(): Promise<boolean> {
  try {
    const res = await fetch("/api/wizard-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // FORM-010: versión de los textos de privacidad que muestra esta página.
      body: JSON.stringify({ privacidad_version: PRIVACIDAD_VERSION }),
    })
    return res.ok
  } catch {
    return false
  }
}
