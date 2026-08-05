import { WizardShell } from "@/components/wizard/wizard-shell"
import type { Metadata } from "next"

export const metadata: Metadata = {
  // La marca la agrega la plantilla `%s | Brújula` del layout raíz.
  title: "Diagnóstico digital gratuito",
  alternates: { canonical: "/diagnostico" },
  description: "Responde algunas preguntas sobre tu negocio y recibe un plan personalizado para digitalizarte y crecer.",
}

export default function DiagnosticoPage() {
  return <WizardShell />
}
 
