import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, ArrowSquareOut, ArrowsClockwise } from "@phosphor-icons/react/dist/ssr"
import { prisma } from "@/lib/prisma"
import { cn } from "@/lib/utils"
import { SubmitButton } from "@/components/admin/submit-button"
import { regenerarDiagnosticoAction } from "@/app/admin/(panel)/visitas/actions"
import { VISITA_ITEMS, VISITA_MENSAJE } from "@/lib/visitas/items"
import { SYMPTOMS_CATALOG } from "@/lib/diagnostico/symptoms-catalog"
import { campanaLabel, esVisitaEnPersona } from "@/lib/presencia/visita"
import { EJE_VISITA_LABEL, TONO_TEXTO, VEREDICTO_PILL, fechaHora } from "@/lib/visitas/admin"
import type { Criterios } from "@/lib/visitas/puntaje"
import { exigirSesionAdmin } from "@/lib/auth/require-admin"

export const dynamic = "force-dynamic"

const VINCULO_LABEL: Record<string, string> = {
  codigo: "por el código de la tarjeta",
  agente: "por la sesión del agente",
  dominio: "por el dominio del sitio",
  nombre: "por nombre y ciudad",
  email: "por el dominio del correo",
  manual: "a mano",
}

/**
 * La tarjeta completa de una visita a mano (visita.html): veredicto, ejes,
 * hallazgos, síntomas, notas y los 22 criterios con su texto. Misma lectura
 * que el detalle de una visita del agente, para compararlas de un vistazo.
 */
export default async function VisitaManoDetalle({ params }: { params: Promise<{ id: string }> }) {
  await exigirSesionAdmin()

  const { id } = await params
  const v = await prisma.visitaExterna.findUnique({
    where: { id },
    include: {
      lead: { select: { id: true, nombre: true, email: true, created_at: true, diagnostico_v2: true } },
      visita_agente: { select: { id: true, estado: true } },
    },
  })
  if (!v) notFound()

  const criterios = (v.criterios as Criterios | null) ?? {}
  const sintomas = v.sintomas.map((sid) => SYMPTOMS_CATALOG.find((s) => s.id === sid)?.nombre ?? sid)
  const mensaje = VISITA_MENSAJE.find((m) => m.label === v.mensaje)
  const conVisitaEnDiagnostico = !!(v.lead?.diagnostico_v2 as { presencia?: { visita?: unknown } } | null)?.presencia?.visita
  const enPersona = esVisitaEnPersona(v.campana)

  const porEje = VISITA_ITEMS.reduce<Record<string, typeof VISITA_ITEMS>>((acc, item) => {
    if (item.id === "c_stand" && !enPersona) return acc
    ;(acc[item.eje] ??= []).push(item)
    return acc
  }, {})

  return (
    <div className="p-6 lg:p-8">
      <Link href="/admin/visitas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> Visitas por fuera</Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-sans text-2xl font-bold text-foreground">{v.negocio}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[v.ciudad, v.giro, v.vende && `vende ${v.vende}`, v.stand && `stand ${v.stand}`].filter(Boolean).join(" · ")}
            {v.url && <> · <a href={v.url} target="_blank" rel="noreferrer" className="hover:text-primary">{v.url.replace(/^https?:\/\/(www\.)?/, "")}</a></>}
            {v.red && <> · {v.red}</>}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className={cn("rounded-full px-2 py-0.5 font-medium", VEREDICTO_PILL[v.veredicto])}>{v.veredicto_titulo}</span>
            <span className="text-muted-foreground">{campanaLabel(v.campana)} · visitado {fechaHora(v.fecha)} · código {v.codigo_corto}</span>
          </div>
        </div>
        <div className="text-right text-sm">
          {v.lead ? (
            <>
              <Link href={`/admin/leads/${v.lead.id}`} className="font-medium text-foreground hover:text-primary">{v.lead.nombre}</Link>
              <div className="text-xs text-muted-foreground">{v.lead.email}</div>
              <div className="text-xs text-emerald-700">Vinculado {VINCULO_LABEL[v.vinculo ?? ""] ?? ""}{v.vinculado_at ? ` el ${fechaHora(v.vinculado_at)}` : ""}</div>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">Sin lead: el dueño no ha entrado al diagnóstico. Se vincula solo cuando entre (código, sitio, nombre + ciudad o correo).</span>
          )}
          {v.visita_agente && <div className="mt-1 text-xs"><Link href={`/admin/visitas/${v.visita_agente.id}`} className="text-primary hover:underline">Ver la visita del agente</Link></div>}
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold text-foreground">La tarjeta</h2>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            {([["¿Te encuentran?", v.enc], ["¿Te entienden?", v.web], ["¿Estás vivo?", v.red_pct]] as const).map(([l, n]) => (
              <div key={l} className="rounded-lg bg-muted/50 p-2"><div className="text-lg font-bold text-foreground">{n}%</div><div className="text-[11px] text-muted-foreground">{l}</div></div>
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
            {v.hallazgos.map((h) => <li key={h}>· {h}</li>)}
          </ul>
          {v.competidor && <p className="mt-3 text-xs"><span className="text-muted-foreground">Competidor: </span>{v.competidor}</p>}
          <p className="mt-1 text-xs"><span className="text-muted-foreground">Prueba del mensaje: </span><span className={TONO_TEXTO[mensaje?.tono ?? ""]}>{v.mensaje ?? "No probado"}</span></p>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold text-foreground">Síntomas sugeridos desde fuera</h2>
          {sintomas.length ? (
            <ul className="mt-2 space-y-1 text-sm">{sintomas.map((s) => <li key={s}>· {s}</li>)}</ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Ninguno.</p>
          )}
          <h2 className="mt-4 text-sm font-semibold text-foreground">En concreto</h2>
          <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{v.evidencia.trim() || "Sin notas."}</p>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold text-foreground">Diagnóstico</h2>
          {!v.lead && <p className="mt-2 text-sm text-muted-foreground">Cuando el dueño entre al wizard, la visita se vincula sola y el diagnóstico la incorpora de origen.</p>}
          {v.lead && conVisitaEnDiagnostico && <p className="mt-2 text-sm text-emerald-700">El diagnóstico del lead ya incluye esta visita.</p>}
          {v.lead && !conVisitaEnDiagnostico && v.lead.diagnostico_v2 && (
            <form action={regenerarDiagnosticoAction} className="mt-2">
              <input type="hidden" name="leadId" value={v.lead.id} />
              <p className="mb-2 text-sm text-muted-foreground">El lead ya tiene diagnóstico, pero se generó antes de vincular esta visita.</p>
              <SubmitButton variant="ghost" pendingLabel="Regenerando (~30 s)…"><ArrowsClockwise className="h-4 w-4" /> Regenerar con la visita</SubmitButton>
            </form>
          )}
          {v.lead && !v.lead.diagnostico_v2 && <p className="mt-2 text-sm text-muted-foreground">El lead existe pero aún no tiene diagnóstico v2.</p>}
          {v.url && <a href={v.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-primary hover:underline">Abrir el sitio <ArrowSquareOut className="h-3.5 w-3.5" /></a>}
        </section>
      </div>

      <div className="mt-8 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Criterio</th>
              <th className="px-4 py-3 font-medium">Lo que se marcó</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(porEje).map(([eje, items]) => (
              <FilasEje key={eje} eje={eje} items={items} criterios={criterios} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function FilasEje({ eje, items, criterios }: { eje: string; items: typeof VISITA_ITEMS; criterios: Criterios }) {
  return (
    <>
      <tr className="bg-muted/30"><td colSpan={2} className="px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{EJE_VISITA_LABEL[eje] ?? eje}</td></tr>
      {items.map((item) => {
        const i = criterios[item.id]
        const opcion = i === undefined ? undefined : item.opciones[i]
        return (
          <tr key={item.id} className="border-b border-border last:border-0">
            <td className="px-4 py-2 align-top">
              <div className="text-xs font-medium text-foreground">{item.titulo}</div>
              <div className="text-[10px] text-muted-foreground"><code>{item.id}</code>{item.ayuda ? ` · ${item.ayuda}` : ""}</div>
            </td>
            <td className="px-4 py-2 align-top">
              {!opcion ? <span className="text-xs text-muted-foreground/60">no revisado</span> : <span className={cn("text-xs", TONO_TEXTO[opcion[1]])}>{opcion[0] || "(neutro)"}</span>}
            </td>
          </tr>
        )
      })}
    </>
  )
}
