import Link from "next/link"
import { CaretRight } from "@phosphor-icons/react/dist/ssr"
import { prisma } from "@/lib/prisma"
import { cn } from "@/lib/utils"
import { agenteConfigurado } from "@/lib/visitas/agente"
import { visitasAutomaticas } from "@/lib/visitas/aprobar"
import { CONFIANZA_PILL, ESTADO_LABEL, ESTADO_PILL, duracion, fechaHora } from "@/lib/visitas/admin"
import type { EntradaVisitaAgente } from "@/lib/visitas/agente"
import { CAMPANA_AGENTE } from "@/lib/visitas/aprobar"
import { VisitasMano, type VisitaFila } from "@/components/admin/visitas-mano"
import { EncargarVisita } from "@/components/admin/encargar-visita"
import { publicacionAutomatica, validacionAutomatica } from "@/lib/ajustes"
import { alternarPublicacionAutomaticaAction, alternarValidacionAutomaticaAction } from "./actions"

export const dynamic = "force-dynamic"

const ESTADOS = ["lista", "en_curso", "pendiente", "fallida", "aprobada", "rechazada"] as const

/**
 * Visitas por fuera hechas por el agente (docs/AGENTE_VISITA_EXTERNA.md).
 * Fase sombra: nada entra al resultado público sin aprobarse desde aquí.
 */
export default async function VisitasAgentePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const filtro = typeof params.estado === "string" && (ESTADOS as readonly string[]).includes(params.estado) ? params.estado : null
  const aviso = { ok: typeof params.ok === "string" ? params.ok : null, error: typeof params.error === "string" ? params.error : null }

  const [visitas, conteos] = await Promise.all([
    prisma.visitaAgente.findMany({
      where: filtro ? { estado: filtro } : undefined,
      orderBy: { created_at: "desc" },
      take: 200,
      select: {
        id: true, estado: true, created_at: true, recibido_at: true, duracion_s: true, confianza: true, intentos: true, sesion_id: true,
        entrada: true, criterios: true, descartados: true, errores: true, revision_comentario: true,
        lead: { select: { id: true, nombre: true, visita: { select: { id: true } } } },
      },
    }),
    prisma.visitaAgente.groupBy({ by: ["estado"], _count: { _all: true } }),
  ])
  const porEstado = Object.fromEntries(conteos.map((c) => [c.estado, c._count._all])) as Record<string, number>
  const total = conteos.reduce((n, c) => n + c._count._all, 0)
  const [validacionAuto, publicacionAuto] = await Promise.all([validacionAutomatica(), publicacionAutomatica()])

  // Visitas hechas a mano (las de Monterrey), con el lead al que ya se
  // reconocieron. Las del agente no van aquí: se materializan al aprobarse.
  const [visitasDb, candidatos] = await Promise.all([
    prisma.visitaExterna.findMany({
      where: { campana: { not: CAMPANA_AGENTE } },
      orderBy: { fecha: "desc" },
      include: { lead: { select: { id: true, nombre: true, email: true, diagnostico_v2: true } } },
    }),
    // Leads sin visita, para colgarles una visita encargada a mano al agente.
    prisma.lead.findMany({
      where: { visita: null },
      orderBy: { created_at: "desc" },
      take: 100,
      select: { id: true, nombre: true, email: true, created_at: true },
    }),
  ])
  const visitasMano: VisitaFila[] = visitasDb.map(({ lead, ...v }) => ({
    ...v,
    lead: lead
      ? {
          id: lead.id,
          nombre: lead.nombre,
          email: lead.email,
          tieneDiagnostico: !!lead.diagnostico_v2,
          conVisitaEnDiagnostico: !!(lead.diagnostico_v2 as { presencia?: { visita?: unknown } } | null)?.presencia?.visita,
        }
      : null,
  }))

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-sans text-2xl font-bold text-foreground">Visitas por fuera</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Lo que el agente revisó de cada negocio al salir del paso 1. En fase sombra: nada llega al resultado público hasta que lo apruebes.
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>Agente: <b className={agenteConfigurado() ? "text-emerald-700" : "text-rose-700"}>{agenteConfigurado() ? "configurado" : "sin AGENTE_WEBHOOK_URL"}</b></div>
          <div>Aprobación: <b>{visitasAutomaticas() ? "automática" : "a mano"}</b> <span className="text-muted-foreground/70">(AGENTE_VISITAS_AUTOMATICAS)</span></div>
          <div>
            Valente: <b className={validacionAuto ? "text-emerald-700" : ""}>{validacionAuto ? "automático" : "a mano"}</b>{" "}
            <form action={alternarValidacionAutomaticaAction} className="inline">
              <button type="submit" className="underline decoration-dotted text-muted-foreground/70 hover:text-foreground">
                {validacionAuto ? "pasar a mano" : "volver a automático"}
              </button>
            </form>
          </div>
          <div>
            Publicación: <b className={publicacionAuto ? "text-emerald-700" : ""}>{publicacionAuto ? "automática" : "con tu aprobación"}</b>{" "}
            <form action={alternarPublicacionAutomaticaAction} className="inline">
              <button type="submit" className="underline decoration-dotted text-muted-foreground/70 hover:text-foreground">
                {publicacionAuto ? "pedir aprobación" : "volver a automática"}
              </button>
            </form>
          </div>
        </div>
      </div>

      {(aviso.ok || aviso.error) && (
        <div className="mb-6 space-y-2">
          {aviso.ok && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{aviso.ok}</p>}
          {aviso.error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800">{aviso.error}</p>}
        </div>
      )}

      <EncargarVisita candidatos={candidatos} configurado={agenteConfigurado()} />

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/admin/visitas" className={cn("rounded-full border px-3 py-1 text-xs font-medium", !filtro ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
          Todas · {total}
        </Link>
        {ESTADOS.map((e) => (
          <Link key={e} href={`/admin/visitas?estado=${e}`} className={cn("rounded-full border px-3 py-1 text-xs font-medium", filtro === e ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
            {ESTADO_LABEL[e]} · {porEstado[e] ?? 0}
          </Link>
        ))}
      </div>

      <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Negocio</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Confianza</th>
              <th className="px-4 py-3 font-medium">Criterios</th>
              <th className="px-4 py-3 font-medium">Duración</th>
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Creada</th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {visitas.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">Todavía no hay visitas{filtro ? ` en «${ESTADO_LABEL[filtro]}»` : ""}.</td></tr>
            )}
            {visitas.map((v) => {
              const entrada = v.entrada as unknown as EntradaVisitaAgente
              const revisados = Object.keys((v.criterios as object | null) ?? {}).length
              const descartados = ((v.descartados as unknown[] | null) ?? []).length
              return (
                <tr key={v.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <Link href={`/admin/visitas/${v.id}`} className="font-medium text-foreground hover:text-primary">{entrada.negocio}</Link>
                    <div className="text-xs text-muted-foreground">{entrada.ciudad}{entrada.giro ? ` · ${entrada.giro}` : ""}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", ESTADO_PILL[v.estado])}>{ESTADO_LABEL[v.estado] ?? v.estado}</span>
                    {v.estado === "pendiente" && v.intentos > 0 && <div className="mt-0.5 text-xs text-rose-700">webhook falló ×{v.intentos}</div>}
                    {v.errores.length > 0 && v.estado === "fallida" && <div className="mt-0.5 max-w-[16rem] truncate text-xs text-muted-foreground" title={v.errores.join(" · ")}>{v.errores[0]}</div>}
                  </td>
                  <td className="px-4 py-3">
                    {v.confianza ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", CONFIANZA_PILL[v.confianza])}>{v.confianza}</span> : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {v.recibido_at ? <>{revisados} con evidencia{descartados > 0 && <span className="text-rose-700"> · {descartados} descartados</span>}</> : "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{duracion(v.duracion_s)}</td>
                  <td className="px-4 py-3">
                    {v.lead ? (
                      <Link href={`/admin/leads/${v.lead.id}`} className="text-foreground hover:text-primary">{v.lead.nombre}</Link>
                    ) : v.sesion_id ? (
                      <span className="text-xs text-muted-foreground">sin terminar el wizard</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">sin lead</span>
                    )}
                    {!v.sesion_id && <div className="text-xs text-primary">encargada desde el admin</div>}
                    {v.lead?.visita && <div className="text-xs text-muted-foreground">tiene visita a mano</div>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{fechaHora(v.created_at)}</td>
                  <td className="px-2 py-3 text-right">
                    <Link href={`/admin/visitas/${v.id}`} className="inline-flex items-center text-muted-foreground hover:text-primary"><CaretRight className="h-4 w-4" /></Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <VisitasMano visitas={visitasMano} />
    </div>
  )
}
