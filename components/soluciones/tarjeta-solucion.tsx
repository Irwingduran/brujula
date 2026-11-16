"use client"

import { motion } from "framer-motion"
import { AgujaBrujula } from "@/components/brujula-svg"
import { useMenosMovimiento } from "@/hooks/use-menos-movimiento"
import { NOTA_PLAN, type Pieza } from "@/lib/soluciones-content"

/**
 * Una solución, explicada por contraste y con un caso concreto.
 *
 * La idea viene de una referencia que trajo el dueño ("te dice cómo hacerlo"
 * contra "lo hace por ti"): una solución se entiende comparando el antes con
 * el después, no leyendo características.
 *
 * Decisiones de diseño (design-system/brujula/pages/soluciones.md):
 * - El contraste es un **viaje, no dos cajas**. "Hoy" queda en gris, hundido;
 *   "Con esto" sale en firme y más oscuro. Entre los dos, la
 *   aguja de la brújula del sitio: al pasar el puntero gira de un lado al otro,
 *   que es exactamente lo que hace el producto, dar un rumbo. Es el detalle que
 *   sólo este proyecto tendría.
 * - No hay "VS": no hay rival, hay un antes y un después del mismo negocio.
 * - El contraste también va escrito ("Hoy" / "Con esto") para quien no
 *   distingue el rosa del violeta.
 * - El caso en monoespaciada, como el documento anotado de "Lo que recibes".
 * - El pie repite la regla de la página en todas las piezas, a propósito.
 */
export function TarjetaSolucion({ pieza, rumbo }: { pieza: Pieza; rumbo: string }) {
  const reducir = useMenosMovimiento()

  return (
    <motion.article
      initial={false}
      whileHover={reducir ? undefined : "activa"}
      whileFocus={reducir ? undefined : "activa"}
      animate="quieta"
      className="group overflow-hidden rounded-3xl border border-border bg-card shadow-[0_1px_2px_rgb(46_16_101/0.04)] transition-shadow hover:shadow-[0_18px_40px_-28px_rgb(46_16_101/0.35)]"
    >
      <header className="flex items-baseline gap-4 px-6 pb-5 pt-6 sm:px-8">
        <span className="font-mono text-xs tabular-nums text-violet-700">{rumbo}</span>
        <div>
          <h3 className="text-balance text-xl font-bold tracking-[-0.02em] sm:text-2xl">{pieza.nombre}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            En el plan aparece como <span className="font-medium text-foreground">{pieza.servicio}</span>
          </p>
        </div>
      </header>

      {/* El viaje: hoy → rumbo → con esto. En móvil se apila, "Hoy" arriba. */}
      <div className="grid items-center gap-4 px-6 pb-7 sm:px-8 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-rose-700">Hoy</p>
          <p className="mt-2 text-pretty text-base leading-relaxed text-slate-500">{pieza.hoy}</p>
        </div>

        {/* La aguja gira al rumbo nuevo cuando la tarjeta recibe el puntero o el foco. */}
        <motion.div
          aria-hidden="true"
          variants={{ quieta: { rotate: -118 }, activa: { rotate: 62 } }}
          transition={{ type: "spring", stiffness: 90, damping: 14 }}
          className="h-12 w-12 shrink-0 justify-self-start rounded-full border border-border bg-card p-1.5 shadow-sm lg:justify-self-center"
        >
          <AgujaBrujula />
        </motion.div>

        <div className="lg:border-l lg:border-border lg:pl-7">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">Con esto</p>
          <p className="mt-2 text-pretty text-base font-medium leading-relaxed text-slate-900">{pieza.conEsto}</p>
        </div>
      </div>

      {/* El caso concreto: lo que pasa, con hora. */}
      <div className="border-t border-border bg-muted/40 px-6 py-6 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Cómo se ve</p>
        <dl className="mt-3.5 space-y-2.5 font-mono text-[0.8125rem] leading-relaxed">
          {pieza.caso.map((linea, i) => (
            <div key={i} className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)]">
              <dt className="text-muted-foreground">{linea.quien}</dt>
              <dd className="text-slate-800">{linea.texto}</dd>
            </div>
          ))}
        </dl>
      </div>

      <footer className="grid gap-x-8 gap-y-5 border-t border-border px-6 py-6 sm:px-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Qué recibes
          </p>
          <ul className="mt-3 grid gap-1.5 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-1">
            {pieza.recibes.map((linea) => (
              <li key={linea} className="flex gap-2">
                <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-violet-700" />
                {linea}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-1.5 text-sm lg:items-end lg:text-right">
          <p className="font-mono text-slate-700">{pieza.tarda}</p>
          <p className="text-muted-foreground">{pieza.industrias}</p>
          <p className="mt-1 text-xs text-muted-foreground">{NOTA_PLAN}</p>
        </div>
      </footer>
    </motion.article>
  )
}
