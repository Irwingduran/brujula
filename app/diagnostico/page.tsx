import { WizardShell } from "@/components/wizard/wizard-shell"
import type { Metadata } from "next"

export const metadata: Metadata = {
  // La marca la agrega la plantilla `%s | Brújula` del layout raíz.
  title: "Diagnóstico digital gratuito",
  alternates: { canonical: "/diagnostico" },
  description: "Responde algunas preguntas sobre tu negocio y recibe un plan personalizado para digitalizarte y crecer.",
}

/**
 * Entrada normal al wizard. No lee `searchParams` a propósito: leerlos vuelve
 * la ruta dinámica, y ésta es la entrada principal del embudo, que conviene
 * servir estática. El caso con precarga vive en `/diagnostico/visita/[token]`.
 */
export default function DiagnosticoPage() {
  return <WizardShell />
}
