import type { Metadata } from "next"
import { WizardShell } from "@/components/wizard/wizard-shell"
import { resolverAccesoSinContar } from "@/lib/public-result-access"
import { precargaDesdeVisita, type PrecargaVisita } from "@/lib/visitas/precarga"

export const metadata: Metadata = {
  title: "Diagnóstico digital gratuito",
  // Canoniza a la entrada normal: esta variante es la misma página con el paso
  // 1 precargado, y no debe competir en buscadores.
  alternates: { canonical: "/diagnostico" },
  robots: { index: false, follow: false },
  description: "Responde algunas preguntas sobre tu negocio y recibe un plan personalizado para digitalizarte y crecer.",
}

/**
 * Entrada al wizard desde el enlace del diagnóstico por fuera: precarga el
 * paso 1 con lo que ya sabemos del negocio para que no reescriba lo que
 * acabamos de revisar.
 *
 * Ruta aparte de `/diagnostico` para que esa siga siendo estática: ésta es la
 * que paga el render por petición y la consulta a la base.
 *
 * El token se resuelve en el servidor por dos razones: una prop del servidor
 * es idéntica en SSR y en el primer render del cliente, así que no repite el
 * problema de hidratación que documenta `wizard-shell.tsx`; y se resuelve sin
 * contar la apertura, porque abrir el wizard no significa que el negocio haya
 * leído su diagnóstico.
 *
 * Un token inválido o revocado no es un error: simplemente arranca el wizard
 * vacío, como cualquier visitante.
 */
export default async function DiagnosticoDesdeVisita({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const acceso = await resolverAccesoSinContar(token)
  const precarga: PrecargaVisita | null = acceso?.visita_externa
    ? precargaDesdeVisita(acceso.visita_externa)
    : null

  return <WizardShell precarga={precarga} />
}
