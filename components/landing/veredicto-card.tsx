import {
  Binoculars,
  CheckCircle,
  MagnifyingGlass,
  Prohibit,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react/dist/ssr"
import { VEREDICTO_EJEMPLO, type VeredictoTono } from "@/lib/landing-content"

const TONO: Record<VeredictoTono, { Icon: typeof XCircle; className: string }> = {
  bad: { Icon: XCircle, className: "text-rose-500" },
  mid: { Icon: WarningCircle, className: "text-amber-500" },
  good: { Icon: CheckCircle, className: "text-emerald-500" },
}

function barColor(pct: number) {
  if (pct < 40) return "bg-rose-500"
  if (pct < 70) return "bg-amber-500"
  return "bg-emerald-500"
}

/**
 * Ilustración del hero: la tarjeta con la que abre el resultado, tal como la
 * ve el dueño. Es un componente de servidor sin estado; misma jerarquía y
 * colores que `PresenciaExterior`, para que lo que se enseña aquí sea lo que
 * se entrega después.
 */
export function VeredictoCard() {
  const { ejes, hallazgos } = VEREDICTO_EJEMPLO

  return (
    <div className="relative mx-auto w-full max-w-[480px]">
      <div className="absolute -inset-8 z-0 rounded-full bg-violet-300/20 blur-3xl" aria-hidden="true" />

      {/* La búsqueda con la que empieza todo: así te busca alguien que no te conoce. */}
      <div
        aria-hidden="true"
        className="absolute -top-5 left-4 z-20 flex items-center gap-2 rounded-full border border-gray-200 bg-white py-1.5 pl-3 pr-4 text-xs text-gray-500 shadow-md sm:-left-6"
      >
        <MagnifyingGlass className="h-3.5 w-3.5 text-violet-700" weight="bold" />
        <span>
          tornillería <span className="text-gray-950">cerca de mí</span>
        </span>
      </div>

      <figure className="relative z-10 overflow-hidden rounded-2xl border border-gray-200 border-l-4 border-l-amber-500 bg-white shadow-xl shadow-violet-950/5">
        <div className="p-5 pt-7 sm:p-6 sm:pt-7">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-violet-700">
              <Binoculars className="h-4 w-4" aria-hidden="true" />
              {VEREDICTO_EJEMPLO.eyebrow}
            </span>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
              {VEREDICTO_EJEMPLO.tag}
            </span>
          </div>

          <p className="mt-3 text-xl font-bold tracking-tight text-gray-950 sm:text-2xl">{VEREDICTO_EJEMPLO.titulo}</p>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">{VEREDICTO_EJEMPLO.frase}</p>

          <dl className="mt-5 space-y-2 rounded-xl border border-gray-100 bg-gray-50/70 px-4 py-3">
            {ejes.map((eje) => (
              <div key={eje.label} className="flex items-center gap-3">
                <dt className="w-28 shrink-0 text-xs font-semibold text-gray-700">{eje.label}</dt>
                <dd className="flex flex-1 items-center gap-3">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200">
                    <span
                      className={`block h-full rounded-full ${barColor(eje.pct)}`}
                      style={{ width: `${eje.pct}%` }}
                    />
                  </span>
                  <span className="w-9 text-right text-xs font-bold text-gray-950">{eje.pct}%</span>
                </dd>
              </div>
            ))}
          </dl>

          <ul className="mt-5 space-y-2">
            {hallazgos.map((h) => {
              const { Icon, className } = TONO[h.tono]
              return (
                <li key={h.texto} className="flex items-start gap-2.5">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${className}`} weight="fill" aria-hidden="true" />
                  <p className={`text-sm leading-snug ${h.tono === "good" ? "text-gray-500" : "text-gray-800"}`}>
                    {h.texto}
                  </p>
                </li>
              )
            })}
          </ul>

          <div className="mt-5 rounded-xl border border-dashed border-gray-200 bg-gray-50/70 px-4 py-3">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">
              <Prohibit className="h-3.5 w-3.5" weight="bold" aria-hidden="true" />
              {VEREDICTO_EJEMPLO.noLabel}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-gray-700">{VEREDICTO_EJEMPLO.no}</p>
          </div>
        </div>

        <figcaption className="border-t border-gray-100 px-5 py-2.5 text-[11px] text-gray-400 sm:px-6">
          {VEREDICTO_EJEMPLO.disclaimer}
        </figcaption>
      </figure>
    </div>
  )
}
