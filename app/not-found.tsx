import { Logo } from "@/components/shared/logo"
import { Footer } from "@/components/landing/footer"
import Link from "next/link"
import { Compass } from "@phosphor-icons/react/dist/ssr"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Página no encontrada",
  robots: { index: false, follow: false },
}

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <nav className="mx-auto flex max-w-6xl items-center px-4 py-3">
          <Logo />
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-20 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent/20">
          <Compass className="h-7 w-7 text-accent" />
        </div>
        <h1 className="mt-6 font-sans text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          No encontramos esta página
        </h1>
        <p className="mt-3 text-muted-foreground">
          El enlace puede estar mal escrito o haber caducado. Empieza desde aquí:
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/diagnostico"
            className="rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-all hover:opacity-90"
          >
            Hacer mi diagnóstico gratis
          </Link>
          <Link
            href="/"
            className="rounded-xl border-2 border-border bg-white px-6 py-3 text-sm font-semibold text-foreground transition-all hover:border-primary/50 hover:shadow-md"
          >
            Volver al inicio
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  )
}
