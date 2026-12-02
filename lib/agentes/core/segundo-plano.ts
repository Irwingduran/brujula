import { after } from "next/server"

/**
 * Corre una tarea que debe terminar aunque la respuesta ya salió.
 *
 * Por qué no `void tarea()` a secas: en una función serverless el runtime
 * puede congelarse en cuanto se responde, y la bitácora o el sellado de
 * `last_used_at` se perderían a mitad. `after()` es justo para eso.
 *
 * Por qué no `after()` a secas: lanza «after was called outside a request
 * scope» cuando se llama fuera de una petición, y el núcleo se usa también
 * desde scripts y desde pruebas que invocan las funciones directamente. Ahí se
 * cae a `void`, que en esos contextos alcanza porque el proceso no se congela.
 *
 * Nunca lanza: una tarea de segundo plano no debe tumbar lo que la encargó.
 */
export function despuesDeResponder(tarea: () => Promise<unknown>) {
  const correr = () =>
    tarea().catch((error) => console.error("[agentes] Tarea de segundo plano falló:", error))

  try {
    after(correr)
  } catch {
    // Fuera de una petición (scripts, pruebas): se corre y ya.
    void correr()
  }
}
