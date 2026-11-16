"use client"

import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { useMenosMovimiento } from "@/hooks/use-menos-movimiento"
import { DOLORES, rumboDe } from "@/lib/soluciones-content"

/** Marca qué sección estás leyendo, sin escuchar el scroll. */
function useSeccionActiva(ids: readonly string[]): string {
  const [activa, setActiva] = useState(ids[0])

  useEffect(() => {
    const nodos = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[]
    if (nodos.length === 0) return

    const observador = new IntersectionObserver(
      (entradas) => {
        const visible = entradas
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible) setActiva(visible.target.id)
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0, 0.3, 0.6] },
    )
    nodos.forEach((n) => observador.observe(n))
    return () => observador.disconnect()
  }, [ids])

  return activa
}

/**
 * Carta de rumbos: la navegación de /soluciones.
 *
 * La página mide siete pantallas en escritorio y casi doce en el celular. Sin
 * esto, a la tercera solución ya no sabes cuántas faltan ni cómo volver. Cada
 * problema lleva su rumbo en grados, como en una carta de navegación: es el
 * detalle que sólo este proyecto tendría, y de paso da el ritmo que seis
 * tarjetas iguales no dan.
 *
 * En escritorio es un riel pegajoso a la izquierda; en el celular, una fila de
 * fichas que se queda bajo el menú y se desliza. La marca activa viaja con
 * `layoutId`, así que se desplaza entre rumbos en vez de parpadear.
 */
export function Rumbos() {
  const ids = DOLORES.map((d) => d.id)
  const activa = useSeccionActiva(ids)
  const reducir = useMenosMovimiento()

  // En el celular las fichas no caben: la activa se trae a la vista sola, o
  // el rumbo que estás leyendo se queda fuera de la pantalla.
  useEffect(() => {
    const ficha = document.querySelector(`[data-ficha="${activa}"]`)
    ficha?.scrollIntoView({ block: "nearest", inline: "center", behavior: reducir ? "auto" : "smooth" })
  }, [activa, reducir])

  return (
    <>
      {/* Escritorio: riel pegajoso. */}
      <nav aria-label="Problemas" className="sticky top-28 hidden self-start lg:block">
        <p className="px-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Carta de rumbos
        </p>
        <ul className="mt-4 flex flex-col">
          {DOLORES.map((dolor, i) => {
            const esActiva = activa === dolor.id
            return (
              <li key={dolor.id} className="relative">
                {esActiva && (
                  <motion.span
                    layoutId={reducir ? undefined : "rumbo-activo"}
                    className="absolute inset-y-0 left-0 w-0.5 rounded-full bg-violet-700"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <a
                  href={`#${dolor.id}`}
                  aria-current={esActiva ? "true" : undefined}
                  className={`flex min-h-11 items-baseline gap-3 border-l border-border py-2.5 pl-3 pr-2 text-sm transition-colors ${
                    esActiva ? "border-transparent text-slate-900" : "text-muted-foreground hover:text-slate-700"
                  }`}
                >
                  <span
                    className={`font-mono text-xs tabular-nums ${esActiva ? "text-violet-700" : "text-slate-400"}`}
                  >
                    {rumboDe(i)}
                  </span>
                  <span className="text-pretty leading-snug">{dolor.titulo}</span>
                </a>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* Celular: fichas que se quedan bajo el menú. */}
      <nav
        aria-label="Problemas"
        className="sticky top-16 z-30 -mx-5 min-w-0 border-b border-border bg-background/85 backdrop-blur-sm sm:-mx-6 lg:hidden"
      >
        <ul className="flex snap-x gap-2 overflow-x-auto px-5 py-3 sm:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {DOLORES.map((dolor, i) => {
            const esActiva = activa === dolor.id
            return (
              <li key={dolor.id} className="snap-start">
                <a
                  data-ficha={dolor.id}
                  href={`#${dolor.id}`}
                  aria-current={esActiva ? "true" : undefined}
                  className={`flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm transition-colors ${
                    esActiva
                      ? "border-violet-700 bg-violet-700 text-white"
                      : "border-border bg-card text-slate-600"
                  }`}
                >
                  <span className={`font-mono text-xs tabular-nums ${esActiva ? "text-violet-200" : "text-slate-400"}`}>
                    {rumboDe(i)}
                  </span>
                  {dolor.corto}
                </a>
              </li>
            )
          })}
        </ul>
      </nav>
    </>
  )
}
