import Link from "next/link"
import { CaretRight } from "@phosphor-icons/react/dist/ssr"
import { prisma } from "@/lib/prisma"
import { cn } from "@/lib/utils"
import { fechaHora } from "@/lib/visitas/admin"
import { conteosPorGrupo, estadoValidacion } from "@/lib/validador/taxonomia"
import type { ComponenteValidado } from "@/lib/validador/resultado"
import { validacionAutomatica, publicacionAutomatica } from "@/lib/ajustes"
import { exigirSesionAdmin } from "@/lib/auth/require-admin"

export const dynamic = "force-dynamic"

const ESTADOS = ["publicada", "recibida", "enviada", "en_espera", "pendiente", "fallida", "rechazada"] as const

function duracionEntre(a: Date | null, b: Date | null): string {
  if (!a || !b) return "—"
  const s = Math.round((b.getTime() - a.getTime()) / 1000)
  if (s < 90) return `${s}s`
  if (s < 5400) return `${Math.round(s / 60)}m`
  return `${Math.round(s / 3600)}h`
}

/**
 * El tablero de Estocolmo: qué se le ha encargado, qué contestó, cuánto tardó
 * y qué está encontrando. La radiografía de cada encargo vive en el detalle.
 */
export default async function ValidacionesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirSesionAdmin()

  const params = await searchParams
  const filtro = typeof params.estado === "string" && (ESTADOS as readonly string[]).includes(params.estado) ? params.estado : null

  const [validaciones, conteos, validacionAuto, publicacionAuto] = await Promise.all([
    prisma.validacion.findMany({
      where: filtro ? { estado: filtro } : undefined,
      orderBy: { created_at: "desc" },
      take: 100,
      select: {
        id: true, estado: true, created_at: true, enviado_at: true, recibido_at: true, publicado_at: true,
        intentos: true, errores: true, resultado: true,
        lead: { select: { id: true, nombre: true, nombre_negocio: true } },
      },
    }),
    prisma.validacion.groupBy({ by: ["estado"], _count: { _all: true } }),
    validacionAutomatica(),
    publicacionAutomatica(),
  ])
  const porEstado = Object.fromEntries(conteos.map((c) => [c.estado, c._count._all])) as Record<string, number>
  const total = conteos.reduce((n, c) => n + c._count._all, 0)

  // Métricas sobre lo listado (con 100 filas alcanza de sobra hoy).
  const contestadas = validaciones.filter((v) => v.enviado_at && v.recibido_at)
  const tiempos = contestadas.map((v) => (v.recibido_at!.getTime() - v.enviado_at!.getTime()) / 1000)
  const mediana = tiempos.length ? [...tiempos].sort((a, b) => a - b)[Math.floor(tiempos.length / 2)] : null
  const hallazgos = { coinciden: 0, punto_ciego: 0, en_orden: 0, revisados: 0 }
  for (const v of validaciones) {
    const comps = (v.resultado as { componentes?: ComponenteValidado[] } | null)?.componentes ?? []
    const c = conteosPorGrupo(comps)
    hallazgos.coinciden += c.coinciden
    hallazgos.punto_ciego += c.punto_ciego
    hallazgos.en_orden += c.en_orden
    hallazgos.revisados += comps.length
  }

  const metricas = [
    { valor: String(total), nota: "encargos en total" },
    { valor: String(porEstado.publicada ?? 0), nota: "publicadas" },
    { valor: String((porEstado.recibida ?? 0) + (porEstado.en_espera ?? 0) + (porEstado.fallida ?? 0)), nota: "requieren tu atención" },
    { valor: mediana !== null ? (mediana < 90 ? `${Math.round(mediana)}s` : `${Math.round(mediana / 60)}m`) : "—", nota: "respuesta típica de Estocolmo" },
    { valor: hallazgos.revisados ? `${hallazgos.coinciden + hallazgos.punto_ciego}` : "—", nota: `hallazgos (${hallazgos.coinciden} dobles · ${hallazgos.punto_ciego} ciegos)` },
  ]

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-sans text-2xl font-bold text-foreground">Validaciones de Estocolmo</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            La conciliación de cada diagnóstico contra lo observado desde fuera. Lo publicado es lo que ve el negocio.
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>Encargo: <b className={validacionAuto ? "text-emerald-700" : ""}>{validacionAuto ? "automático" : "a mano"}</b></div>
          <div>Publicación: <b className={publicacionAuto ? "text-emerald-700" : ""}>{publicacionAuto ? "automática" : "con tu aprobación"}</b></div>
          <Link href="/admin/agentes" className="text-primary hover:underline">Interruptores en el Resumen →</Link>
        </div>
      </div>

      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {metricas.map((m) => (
          <div key={m.nota} className="rounded-xl border border-border bg-card p-4 text-center">
            <dd className="text-2xl font-bold text-foreground">{m.valor}</dd>
            <dt className="mt-0.5 text-xs text-muted-foreground">{m.nota}</dt>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-2">
        <Link href="/admin/validaciones" className={cn("rounded-full border px-3 py-1 text-xs font-medium", !filtro ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
          Todas · {total}
        </Link>
        {ESTADOS.map((e) => (
          <Link key={e} href={`/admin/validaciones?estado=${e}`} className={cn("rounded-full border px-3 py-1 text-xs font-medium", filtro === e ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
            {estadoValidacion(e).label} · {porEstado[e] ?? 0}
          </Link>
        ))}
      </div>

      <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Negocio</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Veredicto</th>
              <th className="px-4 py-3 font-medium">Hallazgos</th>
              <th className="px-4 py-3 font-medium">Respuesta</th>
              <th className="px-4 py-3 font-medium">Intentos</th>
              <th className="px-4 py-3 font-medium">Creada</th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {validaciones.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">Todavía no hay validaciones{filtro ? ` en «${estadoValidacion(filtro).label}»` : ""}.</td></tr>
            )}
            {validaciones.map((v) => {
              const estado = estadoValidacion(v.estado)
              const r = v.resultado as { veredicto?: string; componentes?: ComponenteValidado[] } | null
              const comps = r?.componentes ?? []
              const c = conteosPorGrupo(comps)
              return (
                <tr key={v.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="px-4 py-3">
                    {v.lead ? (
                      <Link href={`/admin/leads/${v.lead.id}`} className="font-medium text-foreground hover:underline">
                        {v.lead.nombre_negocio || v.lead.nombre}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">(sin lead)</span>
                    )}
                  </td>
                  <td className="px-4 py-3"><span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", estado.cls)}>{estado.label}</span></td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{r?.veredicto ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {comps.length
                      ? <>{comps.length} rev. · <b className="text-rose-700">{c.coinciden} dobles</b> · <b className="text-amber-700">{c.punto_ciego} ciegos</b> · {c.en_orden} bien</>
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{duracionEntre(v.enviado_at, v.recibido_at)}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{v.intentos}{v.errores.length > 0 && <span className="text-rose-600"> ⚠</span>}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{fechaHora(v.created_at)}</td>
                  <td className="px-2 py-3">
                    <Link href={`/admin/validaciones/${v.id}`} className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline">
                      Detalle <CaretRight className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
