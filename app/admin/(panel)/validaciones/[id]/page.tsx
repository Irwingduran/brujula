import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, ArrowSquareOut } from "@phosphor-icons/react/dist/ssr"
import { prisma } from "@/lib/prisma"
import { cn } from "@/lib/utils"
import { fechaHora } from "@/lib/visitas/admin"
import { estadoValidacion, grupoDe } from "@/lib/validador/taxonomia"
import { sintomaLegible } from "@/lib/diagnostico/nombres-sintomas"
import type { ComponenteValidado, ResultadoValidador } from "@/lib/validador/resultado"
import type { PayloadValidador } from "@/lib/validador/contrato"
import { esReintentable } from "@/lib/validador/reintentar"
import { publicarValidacionAction, rechazarValidacionAction, reenviarValidacionAction } from "../actions"
import { exigirSesionAdmin } from "@/lib/auth/require-admin"

export const dynamic = "force-dynamic"

const GRUPO_PILL: Record<string, string> = {
  coinciden: "bg-rose-100 text-rose-800",
  punto_ciego: "bg-amber-100 text-amber-800",
  puertas_adentro: "bg-violet-100 text-violet-800",
  en_orden: "bg-emerald-100 text-emerald-800",
  sin_info: "bg-muted text-muted-foreground",
}

/** La radiografía de un encargo: qué salió, qué volvió y qué se decidió. */
export default async function ValidacionDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await exigirSesionAdmin()

  const { id } = await params
  const sp = await searchParams
  const aviso = { ok: typeof sp.ok === "string" ? sp.ok : null, error: typeof sp.error === "string" ? sp.error : null }

  const v = await prisma.validacion.findUnique({
    where: { id },
    include: { lead: { select: { id: true, nombre: true, nombre_negocio: true, email: true } } },
  })
  if (!v) notFound()

  const estado = estadoValidacion(v.estado)
  const payload = v.enviado as unknown as PayloadValidador | null
  const resultado = v.resultado as unknown as ResultadoValidador | null
  const componentes: ComponenteValidado[] = resultado?.componentes ?? []

  const pasos = [
    { etiqueta: "Encargo creado", cuando: v.created_at, detalle: `catálogo v${v.version_catalogo}` },
    { etiqueta: "Enviada a Estocolmo", cuando: v.enviado_at, detalle: `${v.intentos} intento${v.intentos === 1 ? "" : "s"}` },
    { etiqueta: "Resultado recibido", cuando: v.recibido_at, detalle: v.duracion_s ? `declaró ${v.duracion_s}s` : null },
    v.estado === "rechazada"
      ? { etiqueta: "Rechazada", cuando: v.revisado_at, detalle: v.revision_comentario }
      : { etiqueta: "Publicada", cuando: v.publicado_at, detalle: v.revision_comentario },
    { etiqueta: "Aviso al admin", cuando: v.aviso_admin_at, detalle: null },
  ]

  return (
    <div className="p-6 lg:p-8">
      <Link href="/admin/validaciones" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Validaciones
      </Link>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-sans text-2xl font-bold text-foreground">
            {v.lead ? v.lead.nombre_negocio || v.lead.nombre : "(sin lead)"}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Validación <code>{v.id}</code>
            {v.lead && (
              <> · <Link className="text-primary hover:underline" href={`/admin/leads/${v.lead.id}`}>ver lead</Link></>
            )}
          </p>
        </div>
        <span className={cn("rounded-full px-3 py-1 text-xs font-medium", estado.cls)}>{estado.label}</span>
      </div>

      {(aviso.ok || aviso.error) && (
        <div className="mt-4">
          {aviso.ok && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{aviso.ok}</p>}
          {aviso.error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800">{aviso.error}</p>}
        </div>
      )}

      {/* Línea de tiempo + acciones */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-card-foreground">Línea de tiempo</h2>
          <ol className="space-y-2.5">
            {pasos.map((p) => (
              <li key={p.etiqueta} className="flex items-baseline gap-2 text-xs">
                <span className={cn("h-2 w-2 shrink-0 translate-y-[-1px] rounded-full", p.cuando ? "bg-emerald-500" : "bg-border")} />
                <span className={p.cuando ? "text-foreground" : "text-muted-foreground/60"}>
                  <b>{p.etiqueta}</b>
                  {p.cuando && <> · {fechaHora(p.cuando)}</>}
                  {p.cuando && p.detalle && <span className="text-muted-foreground"> · {p.detalle}</span>}
                </span>
              </li>
            ))}
          </ol>
          {v.errores.length > 0 && (
            <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{v.errores.join("; ")}</p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {v.estado === "recibida" && (
              <>
                <form action={publicarValidacionAction}>
                  <input type="hidden" name="id" value={v.id} />
                  <button className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700">
                    Aprobar y publicar
                  </button>
                </form>
                <form action={rechazarValidacionAction}>
                  <input type="hidden" name="id" value={v.id} />
                  <button className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-muted">
                    Rechazar
                  </button>
                </form>
              </>
            )}
            {!v.recibido_at && (esReintentable(v) || v.estado === "fallida" || (v.estado === "pendiente" && !v.enviado_at)) && (
              <form action={reenviarValidacionAction}>
                <input type="hidden" name="id" value={v.id} />
                <button className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-muted">
                  Reenviar a Estocolmo
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Lo que se le mandó: los dos lados */}
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-card-foreground">Lo que se le mandó</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Lado interno · {payload?.interno?.sintomas?.length ?? 0} síntomas</h3>
              <ul className="space-y-2.5">
                {(payload?.interno?.sintomas ?? []).map((s) => (
                  <li key={s.componente} className="text-xs">
                    <p className="font-medium text-foreground">
                      {sintomaLegible(s.componente).nombre}
                      <span className="ml-1.5 text-muted-foreground">sev {s.severidad} · {s.confianza} · {s.procedencia === "cito_visita" ? "citó la visita" : "sólo interno"}</span>
                    </p>
                    <p className="mt-0.5 text-muted-foreground">{s.evidencia}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Lado externo · {(payload?.externo?.productores ?? []).length} productores</h3>
              {(payload?.externo?.productores ?? []).map((pr) => (
                <div key={pr.id} className="mb-3">
                  <p className="text-xs font-medium text-foreground">{pr.id} <span className="text-muted-foreground">· {pr.componentes.length} componentes</span></p>
                  <ul className="mt-1 space-y-0.5">
                    {pr.componentes.map((c) => (
                      <li key={c.componente} className="text-xs text-muted-foreground">
                        {sintomaLegible(c.componente).nombre}: <b className={c.estado === "falla" ? "text-rose-700" : c.estado === "sano" ? "text-emerald-700" : ""}>{c.estado}</b>
                        {c.criterios.length > 0 && ` (${c.criterios.map((cr) => cr.id).join(", ")})`}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Lo que contestó, componente por componente */}
      {componentes.length > 0 && (
        <div className="mt-6 rounded-xl border border-border bg-card p-5">
          <h2 className="mb-1 text-sm font-semibold text-card-foreground">Lo que contestó Estocolmo</h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Veredicto: <b className="text-foreground">{resultado?.veredicto ?? "—"}</b>
            {resultado?.motivoEspera && <span className="text-amber-700"> · {resultado.motivoEspera}</span>}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Componente</th>
                  <th className="py-2 pr-4 font-medium">Conciliación</th>
                  <th className="py-2 pr-4 font-medium">Acción sugerida (interno)</th>
                  <th className="py-2 font-medium">Correlaciones / evidencia</th>
                </tr>
              </thead>
              <tbody>
                {componentes.map((c) => {
                  const links = (c.evidenciaExterna?.productores ?? []).flatMap((p) => p.criterios ?? []).filter((cr) => cr.url)
                  return (
                    <tr key={c.componente} className="border-b border-border/60 align-top last:border-0">
                      <td className="py-2 pr-4 font-medium text-foreground">{sintomaLegible(c.componente).nombre}</td>
                      <td className="py-2 pr-4">
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", GRUPO_PILL[grupoDe(c)])}>{c.estado}</span>
                      </td>
                      <td className="py-2 pr-4 text-muted-foreground">{c.accionSugerida ?? "—"}</td>
                      <td className="py-2 text-muted-foreground">
                        {(c.correlacionadoCon ?? []).join(", ") || "—"}
                        {links.slice(0, 3).map((cr) => (
                          <a key={cr.url} href={cr.url!} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-0.5 text-primary hover:underline">
                            <ArrowSquareOut className="h-3 w-3" />{cr.id}
                          </a>
                        ))}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Los crudos, colapsados: para cuando algo no cuadre */}
      <details className="mt-6 rounded-xl border border-border bg-card p-5">
        <summary className="cursor-pointer text-sm font-semibold text-card-foreground">Cuerpos crudos (payload enviado y resultado tal como llegó)</summary>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <pre className="max-h-96 overflow-auto rounded-lg bg-muted/50 p-3 text-[10px] leading-relaxed">{JSON.stringify(v.enviado, null, 2)}</pre>
          <pre className="max-h-96 overflow-auto rounded-lg bg-muted/50 p-3 text-[10px] leading-relaxed">{v.resultado_raw ? JSON.stringify(v.resultado_raw, null, 2) : "(sin resultado todavía)"}</pre>
        </div>
      </details>
    </div>
  )
}
