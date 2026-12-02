import Link from "next/link"
import { CaretRight, MagnifyingGlass } from "@phosphor-icons/react/dist/ssr"
import { prisma } from "@/lib/prisma"
import type { Prisma } from "@prisma/client"
import { cn } from "@/lib/utils"
import { PIPELINE_STAGES } from "@/lib/constants"
import { fechaHora } from "@/lib/visitas/admin"
import { estadoValidacion } from "@/lib/validador/taxonomia"
import { exigirSesionAdmin } from "@/lib/auth/require-admin"

export const dynamic = "force-dynamic"

const SEGMENTOS = [
  { value: "HOT", label: "HOT", pill: "bg-rose-100 text-rose-800" },
  { value: "WARM", label: "WARM", pill: "bg-amber-100 text-amber-800" },
  { value: "COLD", label: "COLD", pill: "bg-blue-100 text-blue-800" },
] as const

const ETAPAS = new Map(PIPELINE_STAGES.map((s) => [s.value as string, s]))

/**
 * La lista plana de leads: el lugar para encontrar «ese negocio de hace dos
 * semanas». Búsqueda por texto y filtros por segmento, visita y validación;
 * el tablero y el seguimiento son las otras dos vistas del mismo trabajo.
 */
export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirSesionAdmin()

  const params = await searchParams
  const q = typeof params.q === "string" ? params.q.trim() : ""
  const seg = typeof params.seg === "string" && SEGMENTOS.some((s) => s.value === params.seg) ? params.seg : null
  const visita = params.visita === "con" ? "con" : params.visita === "sin" ? "sin" : null
  const validacion = params.validacion === "con" ? "con" : null

  const where: Prisma.LeadWhereInput = {
    ...(q
      ? {
          OR: [
            { nombre: { contains: q, mode: "insensitive" } },
            { nombre_negocio: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { ciudad: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(seg ? { segmento: seg } : {}),
    ...(visita === "con" ? { visitas_agente: { some: { recibido_at: { not: null } } } } : {}),
    ...(visita === "sin" ? { visitas_agente: { none: { recibido_at: { not: null } } } } : {}),
    ...(validacion === "con" ? { validaciones: { some: {} } } : {}),
  }

  const [leads, total] = await Promise.all([
    prisma.lead.findMany({
      where,
      orderBy: { created_at: "desc" },
      take: 100,
      select: {
        id: true, created_at: true, nombre: true, nombre_negocio: true, email: true, ciudad: true,
        segmento: true, estado_pipeline: true,
        visitas_agente: { where: { recibido_at: { not: null } }, take: 1, select: { id: true } },
        validaciones: { orderBy: { created_at: "desc" }, take: 1, select: { id: true, estado: true } },
      },
    }),
    prisma.lead.count({ where }),
  ])

  // Los filtros vigentes, para que cada chip arme su URL conservando el resto.
  const url = (cambios: Record<string, string | null>) => {
    const p = new URLSearchParams()
    const estadoFinal = { q, seg, visita, validacion, ...cambios }
    for (const [k, v] of Object.entries(estadoFinal)) if (v) p.set(k, v)
    const qs = p.toString()
    return `/admin/leads${qs ? `?${qs}` : ""}`
  }

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="font-sans text-2xl font-bold text-foreground">Leads</h1>
        <p className="mt-1 text-sm text-muted-foreground">Todos los negocios que han pasado por el diagnóstico. {total} en total con estos filtros.</p>
      </div>

      <form method="GET" action="/admin/leads" className="mb-4 flex max-w-md items-center gap-2">
        {seg && <input type="hidden" name="seg" value={seg} />}
        {visita && <input type="hidden" name="visita" value={visita} />}
        {validacion && <input type="hidden" name="validacion" value={validacion} />}
        <div className="relative flex-1">
          <MagnifyingGlass className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Negocio, nombre, correo o ciudad…"
            className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>
        <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">Buscar</button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        {SEGMENTOS.map((s) => (
          <Link key={s.value} href={url({ seg: seg === s.value ? null : s.value })} className={cn("rounded-full border px-3 py-1 font-medium", seg === s.value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
            {s.label}
          </Link>
        ))}
        <span className="mx-1 text-border">·</span>
        <Link href={url({ visita: visita === "con" ? null : "con" })} className={cn("rounded-full border px-3 py-1 font-medium", visita === "con" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
          Con visita
        </Link>
        <Link href={url({ visita: visita === "sin" ? null : "sin" })} className={cn("rounded-full border px-3 py-1 font-medium", visita === "sin" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
          Sin visita
        </Link>
        <Link href={url({ validacion: validacion === "con" ? null : "con" })} className={cn("rounded-full border px-3 py-1 font-medium", validacion === "con" ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
          Con validación
        </Link>
        {(q || seg || visita || validacion) && (
          <Link href="/admin/leads" className="px-2 font-medium text-primary hover:underline">Limpiar</Link>
        )}
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Negocio</th>
              <th className="px-4 py-3 font-medium">Contacto</th>
              <th className="px-4 py-3 font-medium">Segmento</th>
              <th className="px-4 py-3 font-medium">Etapa</th>
              <th className="px-4 py-3 font-medium">Visita</th>
              <th className="px-4 py-3 font-medium">Validación</th>
              <th className="px-4 py-3 font-medium">Creado</th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {leads.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">Nada con esos filtros.</td></tr>
            )}
            {leads.map((l) => {
              const etapa = ETAPAS.get(l.estado_pipeline)
              const segInfo = SEGMENTOS.find((s) => s.value === l.segmento)
              const val = l.validaciones[0]
              return (
                <tr key={l.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <Link href={`/admin/leads/${l.id}`} className="font-medium text-foreground hover:underline">
                      {l.nombre_negocio || l.nombre}
                    </Link>
                    {l.ciudad && <span className="ml-1.5 text-xs text-muted-foreground">{l.ciudad}</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{l.nombre} · {l.email}</td>
                  <td className="px-4 py-3">
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", segInfo?.pill ?? "bg-muted text-muted-foreground")}>{l.segmento}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", etapa?.color ?? "bg-muted text-muted-foreground")}>{etapa?.label ?? l.estado_pipeline}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{l.visitas_agente.length ? "✓" : "—"}</td>
                  <td className="px-4 py-3">
                    {val ? (
                      <Link href={`/admin/validaciones/${val.id}`} className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium hover:opacity-80", estadoValidacion(val.estado).cls)}>
                        {estadoValidacion(val.estado).label}
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{fechaHora(l.created_at)}</td>
                  <td className="px-2 py-3">
                    <Link href={`/admin/leads/${l.id}`} className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline">
                      Abrir <CaretRight className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {total > 100 && <p className="mt-2 text-xs text-muted-foreground">Mostrando los 100 más recientes de {total}; afina la búsqueda para ver el resto.</p>}
    </div>
  )
}
