import { PaperPlaneTilt } from "@phosphor-icons/react/dist/ssr"
import { SubmitButton } from "@/components/admin/submit-button"
import { encargarVisitaManualAction } from "@/app/admin/(panel)/visitas/actions"
import { INDUSTRIES } from "@/lib/constants"

/** Lead sin visita al que se puede colgar la visita encargada. */
export interface LeadCandidato {
  id: string
  nombre: string
  email: string
  created_at: Date
}

const input = "w-full rounded-lg border border-border bg-white px-2.5 py-1.5 text-sm"
const label = "block text-xs font-medium text-muted-foreground"

/**
 * Encargo de una visita al agente escrito a mano desde el admin, sin pasar
 * por el wizard: el dueño pone los mismos datos que daría el paso 1 y el
 * agente navega igual. La visita nace sin sesión y, si se elige un lead,
 * ya colgada de él.
 */
export function EncargarVisita({ candidatos, configurado }: { candidatos: LeadCandidato[]; configurado: boolean }) {
  return (
    <details className="mt-6 rounded-xl border border-border bg-card">
      <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-foreground">
        Encargar una visita al agente
        <span className="ml-2 text-xs font-normal text-muted-foreground">sin wizard: tú pones los datos y el agente navega</span>
      </summary>

      {!configurado ? (
        <p className="border-t border-border px-4 py-3 text-sm text-rose-700">
          Falta <code>AGENTE_WEBHOOK_URL</code>: sin ella no hay a quién encargarle la visita.
        </p>
      ) : (
        <form action={encargarVisitaManualAction} className="grid gap-3 border-t border-border px-4 py-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="ev-negocio" className={label}>Nombre del negocio *</label>
            <input id="ev-negocio" name="negocio" required maxLength={200} placeholder="Tacos El Güero" className={input} />
          </div>
          <div>
            <label htmlFor="ev-ciudad" className={label}>Ciudad *</label>
            <input id="ev-ciudad" name="ciudad" required maxLength={120} placeholder="Monterrey, N.L." className={input} />
          </div>
          <div>
            <label htmlFor="ev-vende" className={label}>Qué vende</label>
            <input id="ev-vende" name="vende" maxLength={200} placeholder="tacos de trompo y bebidas" className={input} />
          </div>
          <div>
            <label htmlFor="ev-giro" className={label}>Giro</label>
            <select id="ev-giro" name="giro" defaultValue="" className={input}>
              <option value="">Sin especificar</option>
              {INDUSTRIES.map((i) => (
                <option key={i.value} value={i.value}>{i.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ev-giro-otra" className={label}>Si es «Otra», ¿cuál?</label>
            <input id="ev-giro-otra" name="giro_otra" maxLength={80} placeholder="vivero" className={input} />
          </div>
          <div>
            <label htmlFor="ev-url" className={label}>Sitio web</label>
            <input id="ev-url" name="url" type="url" maxLength={2000} placeholder="https://…" className={input} />
          </div>
          <div>
            <label htmlFor="ev-red" className={label}>Red social</label>
            <input id="ev-red" name="red" maxLength={2000} placeholder="https://instagram.com/… o @usuario" className={input} />
          </div>
          <div>
            <label htmlFor="ev-lead" className={label}>Vincular a un lead sin visita</label>
            <select id="ev-lead" name="leadId" defaultValue="" className={input}>
              <option value="">Ninguno (sólo revisar al negocio)</option>
              {candidatos.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre} · {c.email}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end justify-between gap-3 sm:col-span-2 lg:col-span-1">
            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" name="forzar" className="h-3.5 w-3.5 rounded border-border" />
              Encargar aunque ya haya una viva del mismo negocio
            </label>
            <SubmitButton pendingLabel="Encargando...">
              <PaperPlaneTilt className="h-3.5 w-3.5" /> Encargar
            </SubmitButton>
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-3">
            El agente sólo mira información pública y nunca contacta al negocio. La visita entra a la lista en «en curso» y, cuando el agente la devuelva, la revisas y apruebas aquí como cualquier otra.
          </p>
        </form>
      )}
    </details>
  )
}
