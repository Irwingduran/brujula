import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, ArrowSquareOut, CheckCircle, XCircle, ArrowsClockwise } from "@phosphor-icons/react/dist/ssr"
import { prisma } from "@/lib/prisma"
import { cn } from "@/lib/utils"
import { SubmitButton } from "@/components/admin/submit-button"
import { CompartirVisita } from "@/components/admin/compartir-visita"
import { VisorCapturas } from "@/components/admin/visor-capturas"
import { aprobarVisitaAction, compartirVisitaAction, rechazarVisitaAction, reenviarVisitaAction } from "@/app/admin/(panel)/visitas/actions"
import { VISITA_ITEMS } from "@/lib/visitas/items"
import { criteriosDesdePlaces, filasComparacion, tasaCoincidencia, type FilaComparacion } from "@/lib/visitas/comparar"
import { construirVisitaExterna, type Criterios } from "@/lib/visitas/puntaje"
import { CONFIANZA_PILL, EJE_VISITA_LABEL, ESTADO_LABEL, ESTADO_PILL, TONO_TEXTO, VEREDICTO_PILL, duracion, fechaHora } from "@/lib/visitas/admin"
import type { EntradaVisitaAgente } from "@/lib/visitas/agente"
import type { CapturaSubida, EvidenciaCriterio } from "@/lib/visitas/agente-resultado"
import type { PresenciaAnalysis, WebsiteAnalysis } from "@/lib/ai/contracts"
import type { WizardData } from "@/lib/types"
import { exigirSesionAdmin } from "@/lib/auth/require-admin"

export const dynamic = "force-dynamic"

const ITEMS_POR_ID = new Map(VISITA_ITEMS.map((i) => [i.id, i]))

/** Título legible de un criterio; si no está en la lista, se queda su ID. */
const tituloCriterio = (id: string | null | undefined) => (id ? ITEMS_POR_ID.get(id)?.titulo ?? id : null)

interface NegocioEncontrado {
  nombre?: string; maps_url?: string | null; direccion?: string | null; confianza?: string
  municipio?: string | null; colonia?: string | null; telefonos?: string[]; tienda_terceros?: string[]
}

export default async function VisitaAgenteDetalle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirSesionAdmin()

  const { id } = await params
  const sp = await searchParams
  const aviso = { ok: typeof sp.ok === "string" ? sp.ok : null, error: typeof sp.error === "string" ? sp.error : null }

  const v = await prisma.visitaAgente.findUnique({
    where: { id },
    include: {
      lead: { select: { id: true, nombre: true, email: true, url_sitio: true, contexto_externo_json: true, website_analisis: true, visita: { select: { id: true, criterios: true, negocio: true, fecha: true, campana: true } } } },
      visita_externa: { select: { id: true, lead_id: true } },
    },
  })
  if (!v) notFound()

  const entrada = v.entrada as unknown as EntradaVisitaAgente
  const encontrado = (v.negocio_encontrado as NegocioEncontrado | null) ?? null
  const criterios = (v.criterios as Criterios | null) ?? null
  const evidencia = (v.evidencia as Record<string, EvidenciaCriterio> | null) ?? null
  const descartados = (v.descartados as { id: string; motivo: string }[] | null) ?? []
  const capturas = (v.capturas as unknown as CapturaSubida[] | null) ?? []
  // El visor muestra el título legible del criterio; el ID crudo se queda
  // aparte, porque el agente reporta con él. Para que el enlace "captura" de
  // cada criterio abra el visor con el nombre real del archivo en vez de uno
  // derivado de la URL.
  const conTitulo = (c: CapturaSubida) => ({ ...c, titulo: tituloCriterio(c.criterio) })
  const capturasPorUrl = new Map(capturas.map((c) => [c.url, c]))

  // Columna Places: del lead si ya existe; si no, de la sesión del wizard.
  let presencia: PresenciaAnalysis | null = null
  let website: WebsiteAnalysis | null = null
  let urlSitio: string | null = entrada.url
  if (v.lead) {
    const ctx = v.lead.contexto_externo_json as { presencia?: PresenciaAnalysis; website?: WebsiteAnalysis } | null
    presencia = ctx?.presencia ?? null
    website = ctx?.website ?? ((v.lead.website_analisis as WebsiteAnalysis | null) || null)
    urlSitio = v.lead.url_sitio || urlSitio
  } else if (v.sesion_id) {
    const sesion = await prisma.wizardSession.findUnique({ where: { id: v.sesion_id }, select: { payload: true } })
    const s1 = (sesion?.payload as WizardData | null)?.step1
    presencia = s1?.presencia ?? null
    website = s1?.website_analysis ?? null
  }
  const places = criteriosDesdePlaces(presencia, website, urlSitio)
  const mano = (v.lead?.visita?.criterios as Criterios | null) ?? null
  const filas = filasComparacion(criterios, evidencia, places, mano)
  const tasa = tasaCoincidencia(filas)
  const preview = criterios && Object.keys(criterios).length > 0
    ? construirVisitaExterna({ codigo: v.id, fecha: (v.recibido_at ?? new Date()).toISOString(), negocio: encontrado?.nombre || entrada.negocio, vende: entrada.vende, ciudad: entrada.ciudad, giro: entrada.giro, url: entrada.url, red: entrada.red, competidor: v.competidor, mensaje: v.mensaje, criterios, evidencia: v.notas })
    : null

  const porEje = VISITA_ITEMS.reduce<Record<string, FilaComparacion[]>>((acc, item) => {
    const fila = filas.find((f) => f.id === item.id)
    if (fila) (acc[item.eje] ??= []).push(fila)
    return acc
  }, {})

  const puedeDecidir = v.estado === "lista"
  const puedeReenviar = !v.recibido_at && ["pendiente", "fallida", "en_curso"].includes(v.estado)

  return (
    <div className="p-6 lg:p-8">
      <Link href="/admin/visitas" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> Visitas por fuera</Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-sans text-2xl font-bold text-foreground">{entrada.negocio}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {entrada.ciudad}{entrada.giro ? ` · ${entrada.giro}` : ""}{entrada.vende ? ` · vende ${entrada.vende}` : ""}
            {entrada.url && <> · <a href={entrada.url} target="_blank" rel="noreferrer" className="hover:text-primary">{entrada.url}</a></>}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className={cn("rounded-full px-2 py-0.5 font-medium", ESTADO_PILL[v.estado])}>{ESTADO_LABEL[v.estado] ?? v.estado}</span>
            {v.confianza && <span className={cn("rounded-full px-2 py-0.5 font-medium", CONFIANZA_PILL[v.confianza])}>confianza {v.confianza}</span>}
            {preview && <span className={cn("rounded-full px-2 py-0.5 font-medium", VEREDICTO_PILL[preview.veredicto])}>{preview.veredicto_titulo}</span>}
            <span className="text-muted-foreground">creada {fechaHora(v.created_at)} · entregada {fechaHora(v.recibido_at)} · {duracion(v.duracion_s)} · intentos {v.intentos}</span>
          </div>
        </div>
        <div className="text-right text-sm">
          {v.lead ? (
            <>
              <Link href={`/admin/leads/${v.lead.id}`} className="font-medium text-foreground hover:text-primary">{v.lead.nombre}</Link>
              <div className="text-xs text-muted-foreground">{v.lead.email}</div>
              {v.lead.visita && <div className="text-xs text-muted-foreground">Tiene visita a mano ({v.lead.visita.campana}): es la referencia.</div>}
            </>
          ) : v.sesion_id ? (
            <span className="text-xs text-muted-foreground">Sin lead todavía (no terminó el wizard).</span>
          ) : (
            <span className="text-xs text-muted-foreground">Encargada desde el admin, sin lead.</span>
          )}
          {v.visita_externa && <div className="mt-1 text-xs text-emerald-700">Materializada como VisitaExterna{v.visita_externa.lead_id ? " y vinculada al lead" : ""}.</div>}
        </div>
      </div>

      {(aviso.ok || aviso.error) && (
        <div className="mt-4 space-y-2">
          {aviso.ok && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{aviso.ok}</p>}
          {aviso.error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800">{aviso.error}</p>}
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold text-foreground">Negocio que encontró el agente</h2>
          {encontrado ? (
            <dl className="mt-2 space-y-1 text-sm">
              <div><dt className="inline text-muted-foreground">Nombre: </dt><dd className="inline">{encontrado.nombre}</dd></div>
              {encontrado.direccion && <div><dt className="inline text-muted-foreground">Dirección: </dt><dd className="inline">{encontrado.direccion}</dd></div>}
              {(encontrado.colonia || encontrado.municipio) && <div><dt className="inline text-muted-foreground">Zona: </dt><dd className="inline">{[encontrado.colonia, encontrado.municipio].filter(Boolean).join(", ")}</dd></div>}
              {encontrado.telefonos?.length ? <div><dt className="inline text-muted-foreground">Teléfonos: </dt><dd className="inline">{encontrado.telefonos.join(", ")}</dd></div> : null}
              {encontrado.tienda_terceros?.length ? <div><dt className="inline text-muted-foreground">Tiendas de terceros: </dt><dd className="inline">{encontrado.tienda_terceros.join(", ")}</dd></div> : null}
              {encontrado.maps_url && <div><a href={encontrado.maps_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">Abrir en Maps <ArrowSquareOut className="h-3.5 w-3.5" /></a></div>}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{v.recibido_at ? "El agente no reportó un negocio encontrado." : "Aún sin resultado."}</p>
          )}
          {v.competidor && <p className="mt-3 text-sm"><span className="text-muted-foreground">Competidor: </span>{v.competidor}</p>}
          <p className="mt-1 text-sm"><span className="text-muted-foreground">Prueba del mensaje: </span>{v.mensaje ?? "—"}</p>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold text-foreground">Cómo quedaría la tarjeta</h2>
          {preview ? (
            <>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                {([["¿Te encuentran?", preview.enc], ["¿Te entienden?", preview.web], ["¿Estás vivo?", preview.red_pct]] as const).map(([l, n]) => (
                  <div key={l} className="rounded-lg bg-muted/50 p-2"><div className="text-lg font-bold text-foreground">{n}%</div><div className="text-[11px] text-muted-foreground">{l}</div></div>
                ))}
              </div>
              <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                {preview.hallazgos.map((h) => <li key={h}>· {h}</li>)}
              </ul>
              {preview.sintomas.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Síntomas: {preview.sintomas.join(", ")}</p>}
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Sin criterios con evidencia; no hay tarjeta.</p>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-sm font-semibold text-foreground">Fase sombra</h2>
          <p className="mt-2 text-3xl font-bold text-foreground">
            {tasa.comparados ? `${Math.round((tasa.aciertos / tasa.comparados) * 100)}%` : "—"}
            <span className="ml-2 text-sm font-normal text-muted-foreground">{tasa.comparados ? `${tasa.aciertos}/${tasa.comparados} criterios coinciden` : "sin referencia con qué comparar"}</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Referencia: {mano ? "visita a mano" : Object.keys(places).length ? "Google Places y análisis del sitio" : "ninguna"}.</p>
          {descartados.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-medium text-rose-700">El agente opinó sin pasar las reglas ({descartados.length}):</p>
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                {descartados.map((d) => {
                  const titulo = ITEMS_POR_ID.get(d.id)?.titulo
                  return (
                    <li key={d.id}>
                      {titulo ? <>{titulo} <code className="text-[10px]">{d.id}</code></> : <code>{d.id}</code>} — {d.motivo}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          {v.errores.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-medium text-foreground">Errores que reportó el agente:</p>
              <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">{v.errores.map((e, i) => <li key={i}>· {e}</li>)}</ul>
            </div>
          )}
          {v.notas && <p className="mt-3 whitespace-pre-wrap text-xs text-muted-foreground"><span className="font-medium text-foreground">Notas: </span>{v.notas}</p>}
        </section>
      </div>

      <div className="mt-8 overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Criterio</th>
              <th className="px-4 py-3 font-medium">Agente</th>
              <th className="px-4 py-3 font-medium">Evidencia del agente</th>
              <th className="px-4 py-3 font-medium">Google Places / sitio</th>
              <th className="px-4 py-3 font-medium">A mano</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(porEje).map(([eje, filasEje]) => (
              <FilasEje key={eje} eje={eje} filas={filasEje} capturasPorUrl={capturasPorUrl} />
            ))}
          </tbody>
        </table>
      </div>

      {capturas.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-foreground">Capturas ({capturas.length})</h2>
          <VisorCapturas capturas={capturas.map(conTitulo)} />
        </section>
      )}

      <section className="mt-8 rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold text-foreground">Decisión</h2>
        {v.revisado_at && (
          <p className="mt-1 text-sm text-muted-foreground">
            {ESTADO_LABEL[v.estado]} el {fechaHora(v.revisado_at)}{v.revision_comentario ? ` — «${v.revision_comentario}»` : ""}.
          </p>
        )}
        {puedeDecidir && (
          <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]">
            <form action={aprobarVisitaAction} className="contents">
              <input type="hidden" name="id" value={v.id} />
              <textarea name="comentario" rows={2} placeholder="Comentario (opcional): qué acertó, qué no, qué corregir en el agente." className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm" />
              <div className="flex items-start gap-2">
                <SubmitButton pendingLabel="Aprobando…"><CheckCircle className="h-4 w-4" /> Aprobar</SubmitButton>
              </div>
            </form>
            <form action={rechazarVisitaAction} className="md:col-span-2">
              <input type="hidden" name="id" value={v.id} />
              <input type="text" name="comentario" placeholder="Motivo del rechazo (recomendado)" className="mr-2 w-full max-w-md rounded-lg border border-border bg-white px-3 py-1.5 text-sm" />
              <SubmitButton variant="danger" pendingLabel="Rechazando…"><XCircle className="h-4 w-4" /> Rechazar</SubmitButton>
            </form>
            <p className="text-xs text-muted-foreground md:col-span-2">Aprobar crea la VisitaExterna (campaña agente_v0) y, si el lead no tiene visita a mano, la vincula. El diagnóstico ya generado no se regenera solo.</p>
          </div>
        )}
        {puedeReenviar && (
          <form action={reenviarVisitaAction} className="mt-3">
            <input type="hidden" name="id" value={v.id} />
            <SubmitButton variant="ghost" pendingLabel="Reenviando…"><ArrowsClockwise className="h-4 w-4" /> Reenviar webhook al agente</SubmitButton>
          </form>
        )}
        {v.visita_externa && <CompartirVisita id={v.id} accion={compartirVisitaAction} />}
        {!puedeDecidir && !puedeReenviar && !v.revisado_at && <p className="mt-1 text-sm text-muted-foreground">Nada que decidir en este estado.</p>}
      </section>
    </div>
  )
}

function Celda({ celda }: { celda: { texto: string; tono: "bad" | "mid" | "good" | "" } | null }) {
  if (!celda) return <span className="text-xs text-muted-foreground/60">no revisado</span>
  return <span className={cn("text-xs", TONO_TEXTO[celda.tono])}>{celda.texto}</span>
}

function FilasEje({ eje, filas, capturasPorUrl }: { eje: string; filas: FilaComparacion[]; capturasPorUrl: Map<string, CapturaSubida> }) {
  return (
    <>
      <tr className="bg-muted/30"><td colSpan={5} className="px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{EJE_VISITA_LABEL[eje] ?? eje}</td></tr>
      {filas.map((f) => (
        <tr key={f.id} className={cn("border-b border-border last:border-0", f.coincide === false && "bg-rose-50/60", f.coincide === true && "bg-emerald-50/40")}>
          <td className="px-4 py-2 align-top">
            <div className="text-xs font-medium text-foreground">{ITEMS_POR_ID.get(f.id)?.titulo ?? f.id}</div>
            <div className="text-[10px] text-muted-foreground"><code>{f.id}</code>{f.referencia && <> · ref: {f.referencia === "mano" ? "a mano" : "Places"}</>}</div>
          </td>
          <td className="px-4 py-2 align-top"><Celda celda={f.agente} /></td>
          <td className="px-4 py-2 align-top text-xs text-muted-foreground">
            {f.agente?.evidencia ? (
              <>
                <a href={f.agente.evidencia.url} target="_blank" rel="noreferrer" className="inline-flex max-w-[14rem] items-center gap-1 truncate text-primary hover:underline" title={f.agente.evidencia.url}>{f.agente.evidencia.url.replace(/^https?:\/\//, "")} <ArrowSquareOut className="h-3 w-3 shrink-0" /></a>
                {f.agente.evidencia.nota && <div className="mt-0.5">{f.agente.evidencia.nota}</div>}
                {f.agente.evidencia.captura && (
                  <VisorCapturas
                    comoEnlace
                    capturas={[
                      {
                        criterio: f.id,
                        titulo: ITEMS_POR_ID.get(f.id)?.titulo ?? f.id,
                        url: f.agente.evidencia.captura,
                        nombre: capturasPorUrl.get(f.agente.evidencia.captura)?.nombre ?? f.agente.evidencia.captura.split("/").pop() ?? "captura",
                      },
                    ]}
                  />
                )}
              </>
            ) : f.agente ? "—" : ""}
          </td>
          <td className="px-4 py-2 align-top"><Celda celda={f.places} /></td>
          <td className="px-4 py-2 align-top"><Celda celda={f.mano} /></td>
        </tr>
      ))}
    </>
  )
}
