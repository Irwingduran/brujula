import Link from "next/link"
import { ArrowLeft, Sparkle } from "@phosphor-icons/react/dist/ssr"
import { Logo } from "@/components/shared/logo"
import { DiagnosisExtensionForm } from "@/components/diagnosis/diagnosis-extension-form"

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

          <div className="flex-1 px-4 py-8">
            <div className="rounded-xl bg-primary/5 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/25">
                <Sparkle className="h-5 w-5" weight="fill" />
              </div>
              <p className="mt-4 font-semibold text-foreground">Diagnóstico a fondo</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Afinamos tu plan con el contexto operativo que compartiste.
              </p>
            </div>
          </div>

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
