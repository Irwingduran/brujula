import Link from "next/link"
import { ArrowLeft, Buildings, ChartBar, ChatCircle, Check, Sparkle } from "@phosphor-icons/react/dist/ssr"
import { Logo } from "@/components/shared/logo"
import { DiagnosisExtensionForm } from "@/components/diagnosis/diagnosis-extension-form"

const WIZARD_STEPS = [
  { label: "Tu negocio", description: "Cuéntanos sobre tu negocio", icon: Buildings, completed: true },
  { label: "Tu situación", description: "Entendemos tus necesidades", icon: ChatCircle, completed: true },
  { label: "Análisis", description: "Analizamos tu información", icon: Sparkle, completed: true },
  { label: "Resultados", description: "Tu diagnóstico personalizado", icon: ChartBar, completed: true },
  { label: "Diagnóstico a fondo", description: "Afinamos tu plan", icon: Sparkle, completed: false },
]

export const metadata = {
  title: "Diagnóstico extendido",
  robots: { index: false, follow: false },
}

export default function DiagnosticoExtendidoPage() {
  return (
    <div className="min-h-screen gradient-mesh">
      <header className="sticky top-0 z-50 border-b border-border/50 bg-white/80 backdrop-blur-xl lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver</span>
          </Link>
          <Logo />
          <div className="w-16" />
        </div>
      </header>

      <div className="lg:flex lg:min-h-screen">
        <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-80 lg:flex-col lg:border-r lg:border-border/50 lg:bg-white/70 lg:backdrop-blur-xl">
          <div className="flex items-center gap-3 border-b border-border/50 px-6 py-5">
            <Link
              href="/"
              aria-label="Volver al inicio"
              className="flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Logo />
          </div>

          <nav aria-label="Progreso del diagnóstico" className="flex-1 px-4 py-8">
            <div className="space-y-1">
              {WIZARD_STEPS.map((step, index) => {
                const Icon = step.icon
                const active = !step.completed
                const isLast = index === WIZARD_STEPS.length - 1

                return (
                  <div
                    key={step.label}
                    className={`relative flex items-start gap-4 rounded-xl p-4 ${active ? "bg-primary/5" : ""}`}
                  >
                    {!isLast && (
                      <div className={`absolute left-[1.875rem] top-[3.5rem] h-8 w-0.5 rounded-full ${step.completed ? "bg-accent" : "bg-border"}`} />
                    )}
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all ${
                      step.completed
                        ? "bg-accent text-accent-foreground"
                        : "bg-primary text-primary-foreground shadow-lg shadow-primary/30"
                    }`}>
                      {step.completed ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">{step.label}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{step.description}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </nav>

          <div className="border-t border-border/50 px-6 py-4">
            <p className="text-center text-xs text-muted-foreground">100% gratuito • Sin compromiso</p>
          </div>
        </aside>

        <main className="flex-1 lg:ml-80">
          <div className="mx-auto max-w-2xl px-4 py-8 lg:px-8 lg:py-12">
            <DiagnosisExtensionForm />
          </div>
        </main>
      </div>
    </div>
  )
}
