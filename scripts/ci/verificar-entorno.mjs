// Candado de configuración en el build de Vercel, hermano de
// verificar-migraciones.mjs.
//
// Desde el PR A, si faltan las variables de Upstash en producción el login del
// panel queda cerrado a propósito: vale más que falle de forma visible que
// quedarse sin freno de fuerza bruta sin que nadie lo note. Lo que faltaba era
// enterarse ANTES de desplegar, en vez de descubrirlo intentando entrar.
//
// - Fuera de Vercel (local, CI de pruebas): no hace nada.
// - Previews: avisa y no bloquea.
// - Producción: falla el build con el paso exacto a seguir.
import { evaluarEntorno } from "../../lib/auth/entorno-login.mjs"

const { errores, avisos } = evaluarEntorno(process.env)

for (const aviso of avisos) console.warn(`[entorno] ⚠️  ${aviso}`)

if (errores.length === 0) {
  if (process.env.VERCEL && avisos.length === 0) {
    console.log("[entorno] La configuración del panel está completa.")
  }
  process.exit(0)
}

console.error("")
console.error("════════════════════════════════════════════════════════════════")
console.error("[entorno] 🛑 BUILD DETENIDO: falta configuración del panel")
for (const error of errores) console.error(`[entorno] · ${error}`)
console.error("[entorno] Publicar así dejaría el panel inaccesible.")
console.error("════════════════════════════════════════════════════════════════")
process.exit(1)
