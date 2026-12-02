import Link from "next/link"
import { ArrowsClockwise, CaretRight } from "@phosphor-icons/react/dist/ssr"
import { SubmitButton } from "@/components/admin/submit-button"
import { regenerarDiagnosticoAction } from "@/app/admin/(panel)/visitas/actions"
import { campanaLabel } from "@/lib/presencia/visita"
import { cn } from "@/lib/utils"
import { VEREDICTO_PILL } from "@/lib/visitas/admin"

export interface VisitaFila {
  id: string
  codigo_corto: string
  campana: string
  fecha: Date
  negocio: string
  stand: string | null
  giro: string | null
  url: string | null
  ciudad: string | null
  veredicto: string
  veredicto_titulo: string
  enc: number
  web: number
  red_pct: number
  vinculo: string | null
  lead: { id: string; nombre: string; email: string; conVisitaEnDiagnostico: boolean; tieneDiagnostico: boolean } | null
}

const VINCULO_LABEL: Record<string, string> = {
  codigo: "por tarjeta",
  agente: "por el agente",
  dominio: "por sitio",
  nombre: "por nombre y ciudad",
  email: "por correo",
  manual: "a mano",
}

function fecha(d: Date, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return d.toLocaleDateString("es-MX", { ...opts, timeZone: "America/Monterrey" })
}

/**
 * Revisiones hechas a mano fuera de Brújula (las de Monterrey), ya dentro de
 * la app. Las nuevas las hace el agente. La vinculación con el lead es automática (código de tarjeta, sitio,
 * nombre + ciudad, correo) al crearse el lead y después de cada importación;
 * aquí sólo se ve el estado y se regenera el diagnóstico cuando hace falta.
 */
export function VisitasMano({ visitas }: { visitas: VisitaFila[] }) {
  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-sans text-lg font-bold text-foreground">Visitas a mano</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Se vinculan solas por el código de la tarjeta (?v=), el dominio del sitio, el nombre del negocio con su ciudad, o el dominio del correo.
          </p>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Negocio</th>
              <th className="px-4 py-3 font-medium">Veredicto</th>
              <th className="px-4 py-3 font-medium">Visitado</th>
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Diagnóstico</th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {visitas.map((v) => (
              <tr key={v.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                <td className="px-4 py-3">
                  <Link href={`/admin/visitas/mano/${v.id}`} className="font-medium text-foreground hover:text-primary">{v.negocio}</Link>
                  <div className="text-xs text-muted-foreground">
                    {[v.stand && `Stand ${v.stand}`, v.giro, v.ciudad].filter(Boolean).join(" · ")}
                  </div>
                  <div className="text-[10px] text-muted-foreground/70">{campanaLabel(v.campana)}</div>
                  {v.url && (
                    <a href={v.url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">
                      {v.url.replace(/^https?:\/\/(www\.)?/, "")}
                    </a>
                  )}
                  <div className="text-[10px] text-muted-foreground/70">Código {v.codigo_corto}</div>
                </td>
                <td className="px-4 py-3">
                  <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", VEREDICTO_PILL[v.veredicto] ?? "bg-muted")}>
                    {v.veredicto}
                  </span>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Enc {v.enc}% · Web {v.web}% · Vivo {v.red_pct}%
                  </div>
                </td>
                <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{fecha(v.fecha)}</td>
                <td className="px-4 py-3">
                  {v.lead ? (
                    <div>
                      <Link href={`/admin/leads/${v.lead.id}`} className="font-medium text-foreground hover:text-primary">
                        {v.lead.nombre}
                      </Link>
                      <div className="text-xs text-muted-foreground">{v.lead.email}</div>
                      <span className="mt-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        Vinculado {VINCULO_LABEL[v.vinculo ?? ""] ?? ""}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground/60">Todavía no entra al diagnóstico</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {v.lead?.conVisitaEnDiagnostico ? (
                    <span className="text-xs text-emerald-700">Ya está en el diagnóstico</span>
                  ) : v.lead?.tieneDiagnostico ? (
                    <form action={regenerarDiagnosticoAction}>
                      <input type="hidden" name="leadId" value={v.lead.id} />
                      <SubmitButton variant="ghost" pendingLabel="Regenerando (~30 s)...">
                        <ArrowsClockwise className="h-3.5 w-3.5" /> Regenerar con la visita
                      </SubmitButton>
                    </form>
                  ) : v.lead ? (
                    <span className="text-xs text-muted-foreground/60">Sin diagnóstico aún</span>
                  ) : (
                    <span className="text-xs text-muted-foreground/60">—</span>
                  )}
                </td>
                <td className="px-2 py-3 text-right">
                  <Link href={`/admin/visitas/mano/${v.id}`} className="inline-flex items-center text-muted-foreground hover:text-primary"><CaretRight className="h-4 w-4" /></Link>
                </td>
              </tr>
            ))}
            {visitas.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No hay visitas a mano.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
