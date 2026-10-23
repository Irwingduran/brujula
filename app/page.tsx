import type { Metadata } from "next"
import { Encabezado } from "@/components/landing/encabezado"
import { Hero } from "@/components/landing/hero"
import { QueRevisamos } from "@/components/landing/que-revisamos"
import { LoQueRecibes } from "@/components/landing/lo-que-recibes"
import { TodaviaNo } from "@/components/landing/todavia-no"
import { QuienEstaDetras } from "@/components/landing/quien-esta-detras"
import { ComoFunciona } from "@/components/landing/como-funciona"
import { FAQSection } from "@/components/landing/faq"
import { FinalCta } from "@/components/landing/final-cta"
import { Footer } from "@/components/landing/footer"

export const metadata: Metadata = {
  // El título y la descripción se heredan del layout raíz.
  alternates: { canonical: "/" },
}

/**
 * Landing pública. Es un componente de servidor: sólo las animaciones y el
 * acordeón del FAQ se hidratan en el cliente. El orden cuenta la misma
 * historia que el producto: el diagnóstico empieza por tu negocio, lo de
 * fuera lo complementa, se cruzan en lo que recibes, qué no te vamos a
 * vender, quién está detrás y cómo empezar.
 */
export default function LandingPage() {
  return (
    <div className="min-h-screen">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-violet-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Saltar al contenido
      </a>

      <Encabezado />

      <main id="contenido">
        <Hero />
        <QueRevisamos />
        <LoQueRecibes />
        <TodaviaNo />
        <QuienEstaDetras />
        <ComoFunciona />
        <FAQSection />
        <FinalCta />
      </main>

      <Footer />
    </div>
  )
}
