import type { Metadata } from "next"
import { Encabezado } from "@/components/landing/encabezado"
import { Footer } from "@/components/landing/footer"
import { Reveal } from "@/components/landing/reveal"
import { Cierre } from "@/components/soluciones/cierre"
import { Entrada } from "@/components/soluciones/entrada"
import { Rumbos } from "@/components/soluciones/rumbos"
import { TarjetaSolucion } from "@/components/soluciones/tarjeta-solucion"
import { DOLORES, PIEZAS, rumboDe, SOLUCIONES_PATH } from "@/lib/soluciones-content"

export const metadata: Metadata = {
  title: "Soluciones — Brújula",
  description:
    "Lo que Brújula puede construir, explicado con un caso concreto: seguimiento automático, tus números en una pantalla, recuperación de ventas, reseñas, inventario y atención por WhatsApp.",
  alternates: { canonical: SOLUCIONES_PATH },
  openGraph: {
    title: "Soluciones — Brújula",
    description: "Seis problemas concretos de una pyme y lo que se puede construir para cada uno.",
    url: SOLUCIONES_PATH,
    type: "website",
  },
}

/**
 * Página pública del catálogo.
 *
 * Reglas en design-system/brujula/pages/soluciones.md. La que manda: cada
 * pieza dice qué hace, no qué cuesta, y recuerda que aparece en un plan sólo
 * si el diagnóstico lo pide. Sin precios (BUG-024) y sin promesas de resultado
 * (DEC-027) mientras esas dos sigan abiertas.
 *
 * Agrupada por dolor y no por industria: es el idioma del resto del sitio.
 * Cada problema tiene un rumbo en grados, y la carta de rumbos (`Rumbos`) va
 * pegada mientras lees, porque la página mide siete pantallas.
 */
export default function SolucionesPage() {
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
        <Entrada />

        <div className="px-5 pb-10 sm:px-6">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-14">
            <Rumbos />

            <div className="flex min-w-0 flex-col gap-14 lg:gap-20">
              {DOLORES.map((dolor, i) => {
                const piezas = PIEZAS.filter((pieza) => pieza.dolor === dolor.id)
                if (piezas.length === 0) return null

                return (
                  <section key={dolor.id} id={dolor.id} aria-labelledby={`${dolor.id}-titulo`} className="scroll-mt-40 lg:scroll-mt-32">
                    <Reveal>
                      <p className="font-mono text-xs tabular-nums text-violet-700">{rumboDe(i)}</p>
                      <h2
                        id={`${dolor.id}-titulo`}
                        className="mt-2 text-balance text-2xl font-bold tracking-[-0.03em] sm:text-3xl"
                      >
                        {dolor.titulo}
                      </h2>
                      <p className="mt-2 max-w-2xl text-pretty text-muted-foreground">{dolor.resumen}</p>
                    </Reveal>

                    <div className="mt-7 flex flex-col gap-8">
                      {piezas.map((pieza) => (
                        <Reveal key={pieza.id}>
                          <TarjetaSolucion pieza={pieza} rumbo={rumboDe(i)} />
                        </Reveal>
                      ))}
                    </div>
                  </section>
                )
              })}
            </div>
          </div>
        </div>

        <Cierre />
      </main>

      <Footer />
    </div>
  )
}
