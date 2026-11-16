import Link from "next/link"
import { ArrowsClockwise, LinkSimple, UploadSimple } from "@phosphor-icons/react/dist/ssr"
import { SubmitButton } from "@/components/admin/submit-button"
import { importarVisitasAction, vincularVisitaAction, desvincularVisitaAction, regenerarDiagnosticoAction } from "@/app/admin/visitas/actions"
import { campanaLabel } from "@/lib/presencia/visita"
import { cn } from "@/lib/utils"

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

export interface LeadCandidato {
  id: string
  nombre: string
  email: string
  created_at: Date
}

const VEREDICTO_PILL: Record<string, string> = {
  invisible: "bg-rose-100 text-rose-800",
  dificil: "bg-amber-100 text-amber-800",
  pero: "bg-amber-100 text-amber-800",
  bien: "bg-emerald-100 text-emerald-800",
}

const VINCULO_LABEL: Record<string, string> = {
  codigo: "por tarjeta",
  dominio: "por sitio",
  email: "por correo",
  manual: "a mano",
  agente: "por el agente",
}

function fecha(d: Date, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return d.toLocaleDateString("es-MX", { ...opts, timeZone: "America/Monterrey" })
}

/**
 * Revisiones hechas a mano fuera de Brújula (visita.html), ya dentro de la
 * app: cuáles ya se reconocieron como un lead y cuáles siguen esperando.
 * Desde aquí se importa el CSV, se vincula a mano lo que el cruce automático
 * no alcanzó y se regenera el diagnóstico para que retome la visita.
 */
export function VisitasMano({ visitas, candidatos }: { visitas: VisitaFila[]; candidatos: LeadCandidato[] }) {
  const vinculadas = visitas.filter((v) => v.lead).length

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-sans text-lg font-bold text-foreground">Visitas a mano</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {visitas.length} importadas · {vinculadas} ya son un lead ·{" "}
            {visitas.length - vinculadas} esperando que el dueño entre al diagnóstico.
            Se reconocen solos por el código de la tarjeta (?v=), el dominio del sitio o el del correo.
          </p>
        </div>
        <form action={importarVisitasAction} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            name="campana"
            required
            placeholder="campaña, p. ej. visitas_2026_11"
            pattern="[a-z0-9_-]{2,40}"
            title="Minúsculas, números, guion y guion bajo"
            className="w-48 rounded-lg border border-border bg-white px-2 py-1.5 text-xs"
          />
          <input
            type="file"
            name="archivo"
            accept=".csv,text/csv"
            required
            className="text-xs text-muted-foreground file:mr-2 file:rounded-lg file:border file:border-border file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted"
          />
          <SubmitButton pendingLabel="Importando...">
            <UploadSimple className="h-3.5 w-3.5" /> Importar CSV de visita.html
          </SubmitButton>
        </form>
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
            </tr>
          </thead>
          <tbody>
            {visitas.map((v) => (
              <tr key={v.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                <td className="px-4 py-3">
                  <div className="font-medium text-foreground">{v.negocio}</div>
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
                      <div className="mt-1 flex items-center gap-2 text-[10px]">
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                          Vinculado {VINCULO_LABEL[v.vinculo ?? ""] ?? ""}
                        </span>
                        <form action={desvincularVisitaAction}>
                          <input type="hidden" name="visitaId" value={v.id} />
                          <SubmitButton variant="danger" className="px-0 py-0 text-[10px] font-medium">Quitar</SubmitButton>
                        </form>
                      </div>
                    </div>
                  ) : candidatos.length ? (
                    <form action={vincularVisitaAction} className="flex items-center gap-1.5">
                      <input type="hidden" name="visitaId" value={v.id} />
                      <select name="leadId" required defaultValue="" className="max-w-[200px] rounded-lg border border-border bg-white px-2 py-1 text-xs">
                        <option value="" disabled>Elegir lead…</option>
                        {candidatos.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre} · {c.email} · {fecha(c.created_at)}
                          </option>
                        ))}
                      </select>
                      <SubmitButton variant="ghost" pendingLabel="Vinculando...">
                        <LinkSimple className="h-3.5 w-3.5" /> Vincular
                      </SubmitButton>
                    </form>
                  ) : (
                    <span className="text-xs text-muted-foreground/60">Todavía no entra</span>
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
              </tr>
            ))}
            {visitas.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  Todavía no hay visitas importadas. Exporta el CSV desde visita.html («Exportar CSV») y súbelo aquí.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
