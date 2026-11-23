import { SYMPTOMS_CATALOG } from "@/lib/diagnostico/symptoms-catalog"
import type { ComponenteValidado, ResultadoValidador } from "@/lib/validador/resultado"
import { ResultadoCTAs } from "@/components/diagnosis/resultado-ctas"
import { ServiciosRecomendados } from "@/components/diagnosis/servicios-recomendados"
import { DIAGNOSIS_CTA_MESSAGES } from "@/components/diagnosis/diagnosis-v2-renderer"
import type { Cupon } from "@/lib/origen"
import { CheckCircle, Eye, SealCheck, Warning, CircleDashed, ArrowSquareOut } from "@phosphor-icons/react/dist/ssr"

/**
 * El diagnóstico final: lo que publica el validador (Valente) después de
 * cruzar lo que contó el dueño con lo observado desde fuera. Desde el 22 nov
 * 2026 esta ES la cara del diagnóstico cuando hubo validación — el renderer
 * v2 queda para el provisional y para los leads sin visita.
 */

const NOMBRES = new Map(SYMPTOMS_CATALOG.map((s) => [s.id, { nombre: s.nombre, descripcion: s.descripcion }]))

const VEREDICTOS: Record<string, { titulo: string; detalle: string }> = {
  confirmado: {
    titulo: "Diagnóstico confirmado desde fuera",
    detalle: "Lo que nos contaste coincide con lo que un cliente nuevo encuentra de tu negocio.",
  },
  diagnostico_confiable: {
    titulo: "Diagnóstico confirmado desde fuera",
    detalle: "Lo que nos contaste coincide con lo que un cliente nuevo encuentra de tu negocio.",
  },
  con_reservas: {
    titulo: "Diagnóstico validado, con matices",
    detalle: "La mirada desde fuera coincide en lo principal, con algunos puntos que merecen una segunda vista.",
  },
  contradictorio: {
    titulo: "Encontramos diferencias que valen oro",
    detalle: "Lo que se ve desde fuera no coincide del todo con lo que nos contaste — ahí suele estar lo más útil.",
  },
}

function nombreDe(componente: string) {
  return NOMBRES.get(componente)?.nombre ?? componente.replaceAll("_", " ")
}

const requiereAtencion = (c: ComponenteValidado) => !["sano", "no_observado", "descartado"].includes(c.estado)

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

function TarjetaComponente({ c, atencion }: { c: ComponenteValidado; atencion: boolean }) {
  const links = evidencias(c)
  return (
    <div className={`rounded-xl border p-4 sm:p-5 ${atencion ? "border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20" : "border-border bg-card"}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-foreground">{nombreDe(c.componente)}</p>
          {c.fuerza === "observacion_directa" && (
            <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Eye className="h-3.5 w-3.5" /> Visto directamente desde fuera
            </p>
          )}
        </div>
        {atencion ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
            <Warning className="h-3.5 w-3.5" /> Por atender
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
            <CheckCircle className="h-3.5 w-3.5" /> En orden
          </span>
        )}
      </div>

      {c.accionSugerida && c.accionSugerida !== "Sin acción." && (
        <p className="mt-3 text-sm text-foreground">{c.accionSugerida}</p>
      )}

      {links.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {links.map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ArrowSquareOut className="h-3 w-3" /> Lo que vimos
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

export function DiagnosticoFinal({
  resultado,
  publicadoAt,
  lead,
  segmento,
  cupon,
}: {
  resultado: ResultadoValidador
  publicadoAt: string
  lead: { id: string; email: string; telefono: string | null }
  segmento: string
  cupon: Cupon | null
}) {
  const componentes = resultado.componentes ?? []
  const atender = componentes.filter(requiereAtencion)
  const enOrden = componentes.filter((c) => c.estado === "sano")
  const sinMirar = componentes.filter((c) => c.estado === "no_observado")
  const veredicto = VEREDICTOS[resultado.veredicto ?? ""] ?? {
    titulo: "Tu diagnóstico, validado desde fuera",
    detalle: "Cruzamos lo que nos contaste con lo que un cliente nuevo encuentra de tu negocio.",
  }
  const fecha = new Date(publicadoAt).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })

  return (
    <div className="mt-10 flex flex-col gap-8">
      {/* Veredicto */}
      <section className="glass-card overflow-hidden rounded-2xl">
        <div className="p-6 sm:p-8">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <SealCheck weight="fill" className="h-4 w-4" /> Validado desde fuera · {fecha}
          </p>
          <h2 className="mt-4 font-sans text-2xl font-bold text-foreground">{veredicto.titulo}</h2>
          <p className="mt-2 text-muted-foreground">{veredicto.detalle}</p>

          <dl className="mt-6 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-muted/50 p-3">
              <dd className="text-2xl font-bold text-foreground">{componentes.length}</dd>
              <dt className="text-xs text-muted-foreground">aspectos revisados</dt>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30">
              <dd className="text-2xl font-bold text-amber-700 dark:text-amber-300">{atender.length}</dd>
              <dt className="text-xs text-muted-foreground">por atender</dt>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30">
              <dd className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{enOrden.length}</dd>
              <dt className="text-xs text-muted-foreground">en orden</dt>
            </div>
          </dl>
        </div>
      </section>

      {/* Por atender primero: es lo que la persona vino a buscar */}
      {atender.length > 0 && (
        <section>
          <h3 className="mb-3 font-sans text-lg font-bold text-foreground">Por dónde empezar</h3>
          <div className="flex flex-col gap-3">
            {atender.map((c) => (
              <TarjetaComponente key={c.componente} c={c} atencion />
            ))}
          </div>
        </section>
      )}

      {enOrden.length > 0 && (
        <section>
          <h3 className="mb-3 font-sans text-lg font-bold text-foreground">Lo que ya tienes bien</h3>
          <div className="flex flex-col gap-3">
            {enOrden.map((c) => (
              <TarjetaComponente key={c.componente} c={c} atencion={false} />
            ))}
          </div>
        </section>
      )}

      {sinMirar.length > 0 && (
        <p className="inline-flex items-start gap-2 text-xs text-muted-foreground">
          <CircleDashed className="mt-0.5 h-4 w-4 shrink-0" />
          {sinMirar.length === 1
            ? `Hay 1 aspecto que no se pudo observar desde fuera (${nombreDe(sinMirar[0].componente)}).`
            : `Hay ${sinMirar.length} aspectos que no se pudieron observar desde fuera.`}{" "}
          No significa que estén mal: significa que no dejan huella pública.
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
