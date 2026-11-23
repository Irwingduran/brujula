import { sanoEnPositivo, sintomaLegible } from "@/lib/diagnostico/nombres-sintomas"
import { VISITA_ITEMS } from "@/lib/visitas/items"
import type { ComponenteValidado, ResultadoValidador } from "@/lib/validador/resultado"
import { ResultadoCTAs } from "@/components/diagnosis/resultado-ctas"
import { ServiciosRecomendados } from "@/components/diagnosis/servicios-recomendados"
import { DIAGNOSIS_CTA_MESSAGES } from "@/components/diagnosis/diagnosis-v2-renderer"
import type { Cupon } from "@/lib/origen"
import { cn } from "@/lib/utils"
import {
  ArrowSquareOut,
  ChatCircleText,
  CheckCircle,
  Eye,
  House,
  Scales,
  SealCheck,
  Warning,
} from "@phosphor-icons/react/dist/ssr"

/**
 * El diagnóstico final: lo que publica el validador (Valente) después de
 * cruzar lo que contó el dueño con lo observado desde fuera. La taxonomía de
 * conciliación se traduce aquí a lenguaje de dueño — la `accionSugerida` de
 * Valente habla en interno («añadir al diagnóstico: punto ciego») y por eso
 * sólo se muestra en el admin, nunca en esta página.
 */

const TITULOS_CRITERIOS = new Map(VISITA_ITEMS.map((i) => [i.id, i.titulo]))

const VEREDICTOS: Record<string, { titulo: string; detalle: string }> = {
  confirmado: {
    titulo: "Tu diagnóstico, confirmado desde fuera",
    detalle: "Salimos a buscarte como lo haría un cliente nuevo y cruzamos lo que encontramos con lo que nos contaste. Esto es lo que quedó en firme.",
  },
  diagnostico_confiable: {
    titulo: "Tu diagnóstico, confirmado desde fuera",
    detalle: "Salimos a buscarte como lo haría un cliente nuevo y cruzamos lo que encontramos con lo que nos contaste. Esto es lo que quedó en firme.",
  },
  con_reservas: {
    titulo: "Tu diagnóstico, validado con matices",
    detalle: "La mirada desde fuera coincide en lo principal con lo que nos contaste, con algunos puntos que merecen una segunda vista.",
  },
  contradictorio: {
    titulo: "Encontramos diferencias que valen oro",
    detalle: "Lo que se ve desde fuera no coincide del todo con lo que nos contaste. Ahí suele estar lo más útil de todo el diagnóstico.",
  },
}

/** La taxonomía de Valente, en los grupos que el dueño puede leer. */
type Grupo = "coinciden" | "punto_ciego" | "puertas_adentro" | "en_orden" | "sin_info"

function grupoDe(c: ComponenteValidado): Grupo {
  switch (c.estado) {
    case "sano":
      return "en_orden"
    case "confirmado":
    case "eco":
    case "contradiccion":
    case "discrepancia_de_grado":
      return "coinciden"
    case "solo_externo":
      return "punto_ciego"
    case "solo_interno_observable":
    case "solo_interno_no_observable":
      return "puertas_adentro"
    case "no_observado":
    case "hueco":
    case "descartado":
      return "sin_info"
    default:
      // Un estado nuevo de Valente aparece donde no se pierde, no donde estorba.
      return "coinciden"
  }
}

function nombreDe(componente: string) {
  return sintomaLegible(componente).nombre
}

function evidencias(c: ComponenteValidado): { id: string; url: string }[] {
  const vistas = new Set<string>()
  const out: { id: string; url: string }[] = []
  for (const p of c.evidenciaExterna?.productores ?? []) {
    for (const cr of p.criterios ?? []) {
      if (cr.url && !vistas.has(cr.url)) {
        vistas.add(cr.url)
        out.push({ id: cr.id, url: cr.url })
      }
    }
  }
  return out.slice(0, 4)
}

function EnlacesEvidencia({ c }: { c: ComponenteValidado }) {
  const links = evidencias(c)
  if (!links.length) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {links.map((l) => (
        <a
          key={l.url}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ArrowSquareOut className="h-3 w-3" /> {TITULOS_CRITERIOS.get(l.id) ?? "Lo que vimos"}
        </a>
      ))}
    </div>
  )
}

function Etiqueta({ IconoEtiqueta, className, children }: { IconoEtiqueta: typeof Warning; className: string; children: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <IconoEtiqueta className={cn("h-5 w-5", className)} weight="fill" />
      <span className={cn("text-xs font-bold uppercase tracking-wider", className)}>{children}</span>
    </div>
  )
}

export function DiagnosticoFinal({
  resultado,
  publicadoAt,
  lead,
  segmento,
  cupon,
  evidenciaInterna = {},
}: {
  resultado: ResultadoValidador
  publicadoAt: string
  lead: { id: string; email: string; telefono: string | null }
  segmento: string
  cupon: Cupon | null
  /** La voz del dueño por componente («Nos contaste que…»), sacada del payload enviado. */
  evidenciaInterna?: Record<string, string>
}) {
  const componentes = resultado.componentes ?? []
  const por = (g: Grupo) => componentes.filter((c) => grupoDe(c) === g)
  const coinciden = por("coinciden")
  const puntosCiegos = por("punto_ciego")
  const puertasAdentro = por("puertas_adentro")
  const enOrden = por("en_orden")
  const sinInfo = por("sin_info")

  const veredicto = VEREDICTOS[resultado.veredicto ?? ""] ?? {
    titulo: "Tu diagnóstico, validado desde fuera",
    detalle: "Cruzamos lo que nos contaste con lo que un cliente nuevo encuentra de tu negocio.",
  }
  const fecha = new Date(publicadoAt).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })

  return (
    <div className="mt-10 flex flex-col gap-5">
      {/* Veredicto */}
      <section className="glass-card overflow-hidden rounded-2xl border-l-4 border-l-primary">
        <div className="p-6 sm:p-8">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <SealCheck weight="fill" className="h-4 w-4" /> Validado desde fuera · {fecha}
          </p>
          <h2 className="mt-4 font-sans text-2xl font-bold leading-tight text-foreground">{veredicto.titulo}</h2>
          <p className="mt-2 leading-relaxed text-muted-foreground">{veredicto.detalle}</p>

          <dl className="mt-6 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            <div className="rounded-xl bg-muted/50 p-3">
              <dd className="text-2xl font-bold text-foreground">{componentes.length}</dd>
              <dt className="text-xs text-muted-foreground">aspectos revisados</dt>
            </div>
            <div className="rounded-xl bg-rose-50 p-3 dark:bg-rose-950/30">
              <dd className="text-2xl font-bold text-rose-700 dark:text-rose-300">{coinciden.length}</dd>
              <dt className="text-xs text-muted-foreground">coinciden las dos miradas</dt>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30">
              <dd className="text-2xl font-bold text-amber-700 dark:text-amber-300">{puntosCiegos.length}</dd>
              <dt className="text-xs text-muted-foreground">puntos ciegos</dt>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30">
              <dd className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{enOrden.length}</dd>
              <dt className="text-xs text-muted-foreground">en orden</dt>
            </div>
          </dl>
        </div>
      </section>

      {/* 1 · Donde coinciden las dos miradas: doble evidencia, va primero */}
      {coinciden.length > 0 && (
        <section className="glass-card overflow-hidden rounded-2xl border-l-4 border-l-rose-500">
          <div className="p-6 sm:p-8">
            <Etiqueta IconoEtiqueta={Scales} className="text-rose-600">
              Donde coinciden las dos miradas
            </Etiqueta>
            <p className="-mt-2 mb-5 text-sm text-muted-foreground">
              Lo notas tú y también se nota desde fuera: por aquí se empieza.
            </p>
            <ol className="space-y-5">
              {coinciden.map((c, i) => (
                <li key={c.componente} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-xs font-bold text-rose-700 dark:bg-rose-900/50 dark:text-rose-200">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold leading-snug text-foreground sm:text-base">{nombreDe(c.componente)}</h3>
                    {c.estado === "contradiccion" && (
                      <p className="mt-1 text-sm leading-relaxed text-foreground/90">
                        Desde fuera esto se ve distinto a como lo describiste — vale la pena revisarlo juntos.
                      </p>
                    )}
                    {evidenciaInterna[c.componente] && (
                      <p className="mt-1 flex items-start gap-1.5 text-sm leading-relaxed text-foreground/90">
                        <ChatCircleText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <span>{evidenciaInterna[c.componente]}</span>
                      </p>
                    )}
                    <EnlacesEvidencia c={c} />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* 2 · Puntos ciegos: lo vio la visita, el dueño no lo mencionó */}
      {puntosCiegos.length > 0 && (
        <section className="glass-card overflow-hidden rounded-2xl border-l-4 border-l-amber-500">
          <div className="p-6 sm:p-8">
            <Etiqueta IconoEtiqueta={Eye} className="text-amber-700">
              Lo que se ve desde fuera y no salió en tus respuestas
            </Etiqueta>
            <ol className="space-y-5">
              {puntosCiegos.map((c) => (
                <li key={c.componente} className="flex items-start gap-3">
                  <Warning weight="fill" className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold leading-snug text-foreground sm:text-base">{nombreDe(c.componente)}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-foreground/90">
                      {sintomaLegible(c.componente).descripcion ?? "La revisión desde fuera encontró esta señal."}{" "}
                      Un cliente nuevo se topa con esto antes que tú.
                    </p>
                    <EnlacesEvidencia c={c} />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* 3 · De puertas adentro: la voz del dueño, sin huella pública */}
      {puertasAdentro.length > 0 && (
        <section className="glass-card overflow-hidden rounded-2xl border-l-4 border-l-primary">
          <div className="p-6 sm:p-8">
            <Etiqueta IconoEtiqueta={House} className="text-primary">
              De puertas adentro
            </Etiqueta>
            <p className="-mt-2 mb-5 text-sm text-muted-foreground">
              Esto no se ve desde la calle — lo sabemos porque tú lo contaste, y pesa igual.
            </p>
            <ul className="space-y-4">
              {puertasAdentro.map((c) => (
                <li key={c.componente} className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold leading-snug text-foreground sm:text-base">{nombreDe(c.componente)}</h3>
                    {c.estado === "solo_interno_observable" && (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        lo verificaremos desde fuera
                      </span>
                    )}
                  </div>
                  {evidenciaInterna[c.componente] && (
                    <p className="mt-1 text-sm leading-relaxed text-foreground/90">{evidenciaInterna[c.componente]}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* 4 · En orden: compacto, en cuadrícula */}
      {enOrden.length > 0 && (
        <section className="glass-card overflow-hidden rounded-2xl border-l-4 border-l-emerald-500">
          <div className="p-6 sm:p-8">
            <Etiqueta IconoEtiqueta={CheckCircle} className="text-emerald-600">
              Lo que ya tienes bien
            </Etiqueta>
            <ul className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
              {enOrden.map((c) => (
                <li key={c.componente} className="flex items-center gap-2 text-sm text-foreground">
                  <CheckCircle weight="fill" className="h-4 w-4 shrink-0 text-emerald-500" />
                  {sanoEnPositivo(c.componente)}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {sinInfo.length > 0 && (
        <p className="px-2 text-xs leading-relaxed text-muted-foreground">
          {sinInfo.length === 1
            ? `Queda 1 aspecto sin información suficiente (${nombreDe(sinInfo[0].componente)})`
            : `Quedan ${sinInfo.length} aspectos sin información suficiente (${sinInfo.map((c) => nombreDe(c.componente)).join(", ")})`}
          . No significa que estén mal: todavía no dejan huella que se pueda revisar.
        </p>
      )}

      <ServiciosRecomendados leadId={lead.id} />
      <ResultadoCTAs
        leadId={lead.id}
        email={lead.email}
        telefono={lead.telefono}
        segmento={segmento}
        cupon={cupon}
        ctaMessages={DIAGNOSIS_CTA_MESSAGES}
      />
    </div>
  )
}
