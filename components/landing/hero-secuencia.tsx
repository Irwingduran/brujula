import type { CSSProperties, ReactNode } from "react"
import type { Icon } from "@phosphor-icons/react"
import { Binoculars, ChatCircleDots, Compass, MagnifyingGlass, Plus, XCircle } from "@phosphor-icons/react/dist/ssr"
import { HERO_SECUENCIA } from "@/lib/landing-content"
import { EnVista } from "./en-vista"

/**
 * Ilustración del hero: el producto completo como convergencia. Arriba, dos
 * tarjetas con el mismo peso (lo que nos cuentas tú y lo que vemos por
 * fuera); abajo, la tarjeta grande del plan donde las dos se cruzan. La
 * forma en Y evita lo que hacía la cadena lineal: leer el primer eslabón
 * como si fuera el producto.
 *
 * La animación cuenta esa misma historia en orden, una sola vez: entran las
 * dos fuentes (y en la búsqueda aparece el hueco donde deberías estar), se
 * suman con el "+", las líneas bajan hasta el cruce y de ahí sale el plan,
 * paso por paso. Es CSS (`.hero-entra`, `.hero-brota`, `.hero-traza` en
 * globals.css) con un retardo por pieza: se pinta sin JavaScript y con
 * movimiento reducido se ve completa. `EnVista` la pausa mientras no se vea.
 *
 * Los retardos empiezan después de la entrada del texto del hero (~0.6 s),
 * para que la ilustración no compita con el título.
 *
 * Desde `sm` las fuentes van lado a lado unidas por un "+" y dos líneas que
 * convergen; en móvil se apilan con el "+" entre ellas y la línea recta.
 */

/** Retardos en segundos de cada momento de la secuencia. */
const T = {
  dentro: 0.7,
  fuera: 0.9,
  mas: 1.2,
  hueco: 1.35,
  lineas: 1.55,
  cruce: 2.05,
  bajada: 2.25,
  plan: 2.4,
  pasos: 2.6,
} as const

/** Retardo como variable CSS para las clases de animación. */
function d(segundos: number): CSSProperties {
  return { "--d": `${segundos}s` } as CSSProperties
}

export function HeroSecuencia() {
  const { dentro, fuera, plan } = HERO_SECUENCIA

  return (
    <EnVista className="relative mx-auto w-full max-w-[480px]">
      <div className="relative grid gap-3 sm:grid-cols-2 sm:gap-5">
        <div className="hero-entra h-full" style={d(T.dentro)}>
          <div className="h-full rounded-2xl border border-gray-200 bg-white p-4 shadow-lg shadow-violet-950/5">
            <Encabezado Icon={ChatCircleDots}>{dentro.label}</Encabezado>
            <div className="mt-3 space-y-2">
              {dentro.citas.map((cita) => (
                <blockquote
                  key={cita}
                  className="rounded-xl rounded-tl-sm bg-gray-100 px-3 py-2 text-xs leading-snug text-gray-700"
                >
                  «{cita}»
                </blockquote>
              ))}
            </div>
            <p className="mt-2.5 text-xs text-gray-500">{dentro.nota}</p>
          </div>
        </div>

        {/* En móvil las tarjetas se apilan: el "+" va entre ellas. */}
        <MasBadge className="-my-0.5 mx-auto flex sm:hidden" />

        <div className="hero-entra h-full" style={d(T.fuera)}>
          <div className="h-full rounded-2xl border border-gray-200 bg-white p-4 shadow-lg shadow-violet-950/5">
            <Encabezado Icon={Binoculars}>{fuera.label}</Encabezado>

            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs text-gray-500">
              <MagnifyingGlass className="h-3 w-3 shrink-0 text-violet-700" weight="bold" aria-hidden="true" />
              <span>
                {fuera.busqueda.texto}{" "}
                <span className="font-semibold text-gray-950">{fuera.busqueda.resaltado}</span>
              </span>
            </p>

            {/* Resultados: otros aparecen, tu lugar queda vacío. */}
            <div className="mt-2 space-y-1.5" aria-hidden="true">
              <div className="rounded-lg border border-gray-100 bg-gray-50/70 px-3 py-1.5">
                <div className="h-1.5 w-20 rounded-full bg-gray-200" />
                <div className="mt-1 h-1.5 w-12 rounded-full bg-gray-100" />
              </div>
              <div
                className="hero-brota rounded-lg border-2 border-dashed border-rose-300 bg-rose-50/60 px-3 py-1 text-center text-xs font-bold text-rose-500"
                style={d(T.hueco)}
              >
                {fuera.hueco}
              </div>
            </div>

            <p
              className="hero-entra mt-2.5 flex items-start gap-1.5 text-xs font-bold text-gray-950"
              style={d(T.hueco + 0.1)}
            >
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" weight="fill" aria-hidden="true" />
              {fuera.veredicto}
            </p>
          </div>
        </div>

        {/* Desde sm el "+" flota entre las dos columnas. */}
        <MasBadge className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 sm:flex" />
      </div>

      {/* Las dos fuentes convergen en el plan. */}
      <div className="flex flex-col items-center">
        <svg
          className="hero-traza hidden h-9 w-3/4 sm:block"
          style={d(T.lineas)}
          viewBox="0 0 100 36"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M17 0 C17 24, 50 12, 50 36"
            stroke="#C4B5FD"
            strokeWidth="2"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M83 0 C83 24, 50 12, 50 36"
            stroke="#C4B5FD"
            strokeWidth="2"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div
          aria-hidden="true"
          className="hero-traza h-8 w-0 border-l-2 border-dashed border-violet-300 sm:hidden"
          style={d(T.lineas)}
        />

        <p
          className="hero-brota flex items-center gap-1.5 rounded-full bg-violet-700 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white shadow-md shadow-violet-900/20"
          style={d(T.cruce)}
        >
          <Compass className="h-3.5 w-3.5 shrink-0" weight="fill" aria-hidden="true" />
          {HERO_SECUENCIA.cruce}
        </p>

        <div
          aria-hidden="true"
          className="hero-traza h-5 w-0 border-l-2 border-dashed border-violet-300"
          style={d(T.bajada)}
        />
      </div>

      <div
        className="hero-entra overflow-hidden rounded-2xl border border-gray-200 border-l-4 border-l-violet-700 bg-white shadow-xl shadow-violet-950/10"
        style={d(T.plan)}
      >
        <div className="p-5 sm:p-6">
          <Encabezado Icon={Compass}>{plan.label}</Encabezado>

          <ul className="mt-4 space-y-3">
            {plan.pasos.map((paso, i) => (
              <Paso key={paso.horizonte} delay={T.pasos + i * 0.15}>
                <Horizonte className={i === 0 ? "bg-violet-700 text-white" : "bg-violet-100 text-violet-700"}>
                  {paso.horizonte}
                </Horizonte>
                <p className="text-sm leading-snug text-gray-800">{paso.texto}</p>
              </Paso>
            ))}
            <Paso delay={T.pasos + plan.pasos.length * 0.15}>
              <Horizonte className="bg-rose-50 text-rose-600">{plan.no.horizonte}</Horizonte>
              <p className="text-sm leading-snug text-gray-500">
                <s className="text-gray-500">{plan.no.tachado}</s>: {plan.no.resto}
              </p>
            </Paso>
          </ul>
        </div>

        <p className="border-t border-gray-100 px-5 py-2.5 text-xs text-gray-500 sm:px-6">{HERO_SECUENCIA.disclaimer}</p>
      </div>
    </EnVista>
  )
}

/** Renglón del plan: entra después de la tarjeta, uno tras otro. */
function Paso({ delay, children }: { delay: number; children: ReactNode }) {
  return (
    <li className="hero-entra flex items-start gap-3" style={d(delay)}>
      {children}
    </li>
  )
}

/** Encabezado de tarjeta: icono + etiqueta, como los bloques del resultado real. */
function Encabezado({ Icon, children }: { Icon: Icon; children: string }) {
  return (
    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-violet-700">
      <Icon className="h-4 w-4 shrink-0" weight="fill" aria-hidden="true" />
      {children}
    </p>
  )
}

/** Chip de horizonte del plan (Primero / Después / Todavía no). */
function Horizonte({ className, children }: { className: string; children: string }) {
  return (
    <span
      className={`inline-flex w-24 shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold uppercase ${className}`}
    >
      {children}
    </span>
  )
}

/** El "+" entre las dos fuentes: se suman, ninguna va primero. Brota cuando ya están las dos. */
function MasBadge({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`hero-brota z-10 h-7 w-7 items-center justify-center rounded-full border border-violet-200 bg-white text-violet-700 shadow-sm ${className}`}
      style={d(T.mas)}
    >
      <Plus className="h-3.5 w-3.5" weight="bold" />
    </span>
  )
}
