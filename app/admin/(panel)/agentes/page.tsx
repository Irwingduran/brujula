import Link from "next/link"
import { CaretRight } from "@phosphor-icons/react/dist/ssr"
import { prisma } from "@/lib/prisma"
import { cn } from "@/lib/utils"
import { agenteConfigurado } from "@/lib/visitas/agente"
import { visitasAutomaticas } from "@/lib/visitas/aprobar"
import { validadorConfigurado } from "@/lib/validador/enviar"
import { firmante, lisboaActiva, publicacionAutomatica, topeSinRespuesta, validacionAutomatica } from "@/lib/ajustes"
import { credencialesVigentes } from "@/lib/agentes/core/auth"
import { estadoValidacion } from "@/lib/validador/taxonomia"
import { ESTADO_LABEL, ESTADO_PILL, fechaHora } from "@/lib/visitas/admin"
import { alternarEncargoAction, alternarLisboaAction, alternarPublicacionAction } from "./actions"
import { exigirSuperadmin } from "@/lib/auth/require-admin"

export const dynamic = "force-dynamic"

/** Las señales de Lisboa, en palabras del dueño y no del esquema. */
const ETIQUETA_SENAL: Record<string, string> = {
  sin_consentimiento: "falta permiso",
  dato_faltante: "falta un dato",
  en_riesgo: "en riesgo",
  listo_siguiente_modulo: "listo para otro módulo",
  requiere_humano: "para ti",
  otro: "aviso",
}

function medianaSegundos(valores: number[]): string {
  if (!valores.length) return "—"
  const m = [...valores].sort((a, b) => a - b)[Math.floor(valores.length / 2)]
  return m < 90 ? `${Math.round(m)}s` : m < 5400 ? `${Math.round(m / 60)}m` : `${Math.round(m / 3600)}h`
}

function Interruptor({ etiqueta, prendido, textoOn, textoOff, accion, boton }: {
  etiqueta: string
  prendido: boolean
  textoOn: string
  textoOff: string
  accion: () => Promise<void>
  boton: string
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3">
      <div>
        <p className="text-sm font-medium text-foreground">{etiqueta}</p>
        <p className={cn("text-xs", prendido ? "text-emerald-700" : "text-amber-700")}>{prendido ? textoOn : textoOff}</p>
      </div>
      <form action={accion}>
        <button type="submit" className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
          {boton}
        </button>
      </form>
    </div>
  )
}

/**
 * El Resumen de la operación de agentes: la salud de Kioto, Estocolmo y Lisboa
 * en una pantalla, los interruptores en un solo lugar, y lo que requiere
 * atención. Cuando llegue otro agente, se agrega aquí un bloque — no un botón
 * al menú.
 *
 * Lisboa se mide distinto que los otros dos: ellos reciben un encargo y
 * contestan, así que su salud es «cuánto tarda». Lisboa propone mensajes que
 * NADIE manda hasta que el dueño los apruebe, así que lo que importa es cuánto
 * se le acumuló en la bandeja.
 */
export default async function AgentesPage() {
  // Los interruptores de esta página son del dueño (ver actions.ts).
  await exigirSuperadmin()

  const haceUnaSemana = new Date(Date.now() - 7 * 24 * 3600 * 1000)
  const [
    visitasPorEstado,
    validacionesPorEstado,
    visitasRecientes,
    validacionesRecientes,
    encargoAuto,
    publicacionAuto,
    atencionVisitas,
    atencionValidaciones,
    borradoresPorEstado,
    tareasPorEstado,
    tareasCerradas,
    credencialesLisboa,
    lisboaPrendida,
    firma,
    tope,
    senalesAbiertas,
  ] = await Promise.all([
      prisma.visitaAgente.groupBy({ by: ["estado"], _count: { _all: true } }),
      prisma.validacion.groupBy({ by: ["estado"], _count: { _all: true } }),
      prisma.visitaAgente.findMany({
        where: { recibido_at: { not: null }, created_at: { gte: haceUnaSemana } },
        select: { created_at: true, recibido_at: true },
        take: 50, orderBy: { created_at: "desc" },
      }),
      prisma.validacion.findMany({
        where: { recibido_at: { not: null }, created_at: { gte: haceUnaSemana } },
        select: { enviado_at: true, recibido_at: true },
        take: 50, orderBy: { created_at: "desc" },
      }),
      validacionAutomatica(),
      publicacionAutomatica(),
      prisma.visitaAgente.findMany({
        where: { estado: { in: ["fallida", "lista"] } },
        select: { id: true, estado: true, created_at: true, entrada: true },
        orderBy: { created_at: "desc" }, take: 5,
      }),
      prisma.validacion.findMany({
        where: { estado: { in: ["recibida", "en_espera", "fallida"] } },
        select: { id: true, estado: true, created_at: true, lead: { select: { nombre: true, nombre_negocio: true } } },
        orderBy: { created_at: "desc" }, take: 5,
      }),
      prisma.borrador.groupBy({ by: ["estado"], _count: { _all: true } }),
      prisma.tareaSeguimiento.groupBy({ by: ["estado"], _count: { _all: true } }),
      prisma.tareaSeguimiento.findMany({
        where: { completada_at: { not: null }, created_at: { gte: haceUnaSemana } },
        select: { created_at: true, completada_at: true },
        take: 50, orderBy: { created_at: "desc" },
      }),
      credencialesVigentes("lisboa"),
      lisboaActiva(),
      firmante(),
      topeSinRespuesta(),
      prisma.senalAgente.findMany({
        where: { agente: "lisboa", atendida_at: null },
        select: { id: true, tipo: true, detalle: true, created_at: true, contacto_id: true },
        orderBy: { created_at: "desc" }, take: 5,
      }),
    ])

  const visitas = Object.fromEntries(visitasPorEstado.map((c) => [c.estado, c._count._all])) as Record<string, number>
  const validaciones = Object.fromEntries(validacionesPorEstado.map((c) => [c.estado, c._count._all])) as Record<string, number>
  const totalVisitas = visitasPorEstado.reduce((n, c) => n + c._count._all, 0)
  const totalValidaciones = validacionesPorEstado.reduce((n, c) => n + c._count._all, 0)
  const respuestaKioto = medianaSegundos(visitasRecientes.map((v) => (v.recibido_at!.getTime() - v.created_at.getTime()) / 1000))
  const respuestaEstocolmo = medianaSegundos(
    validacionesRecientes.filter((v) => v.enviado_at).map((v) => (v.recibido_at!.getTime() - v.enviado_at!.getTime()) / 1000),
  )
  const respuestaLisboa = medianaSegundos(
    tareasCerradas.map((t) => (t.completada_at!.getTime() - t.created_at.getTime()) / 1000),
  )

  // El negocio de cada señal, para que la fila diga de quién se trata y el
  // enlace caiga en la búsqueda del panel de Seguimiento, que es la que sí
  // abre el contacto (/admin/contactos?buscar=).
  const negociosDeSenales = senalesAbiertas.length
    ? Object.fromEntries(
        (
          await prisma.contactoComercial.findMany({
            where: { id: { in: senalesAbiertas.map((s) => s.contacto_id).filter((id): id is string => !!id) } },
            select: { id: true, negocio: true },
          })
        ).map((c) => [c.id, c.negocio]),
      )
    : {}

  const borradores = Object.fromEntries(borradoresPorEstado.map((c) => [c.estado, c._count._all])) as Record<string, number>
  const tareas = Object.fromEntries(tareasPorEstado.map((c) => [c.estado, c._count._all])) as Record<string, number>
  const totalTareas = tareasPorEstado.reduce((n, c) => n + c._count._all, 0)

  const agentes = [
    {
      nombre: "Kioto",
      papel: "Visita el negocio desde fuera, como un cliente nuevo",
      href: "/admin/visitas",
      configurado: agenteConfigurado(),
      configuradoNota: "AGENTE_WEBHOOK_URL",
      total: totalVisitas,
      respuesta: respuestaKioto,
      estados: ["lista", "en_curso", "pendiente", "fallida", "aprobada"].map((e) => ({
        clave: e,
        label: ESTADO_LABEL[e] ?? e,
        pill: ESTADO_PILL[e] ?? "bg-muted text-muted-foreground",
        n: visitas[e] ?? 0,
      })),
      extra: `Aprobación ${visitasAutomaticas() ? "automática" : "a mano"} (AGENTE_VISITAS_AUTOMATICAS)`,
      filtrable: true,
    },
    {
      nombre: "Estocolmo",
      papel: "Concilia lo que contó el dueño con lo observado; su resultado es el diagnóstico",
      href: "/admin/validaciones",
      configurado: validadorConfigurado(),
      configuradoNota: "VALIDADOR_WEBHOOK_URL/KEY",
      total: totalValidaciones,
      respuesta: respuestaEstocolmo,
      estados: ["publicada", "recibida", "enviada", "en_espera", "fallida"].map((e) => ({
        clave: e,
        label: estadoValidacion(e).label,
        pill: estadoValidacion(e).cls,
        n: validaciones[e] ?? 0,
      })),
      extra: null,
      filtrable: true,
    },
    {
      nombre: "Lisboa",
      papel: "Da seguimiento a los clientes: propone el mensaje, tú lo apruebas y lo mandas",
      href: "/admin/contactos",
      // A Lisboa no la conecta una variable de entorno sino una credencial en
      // la base, que se emite con scripts/agentes/emitir-token.ts.
      configurado: credencialesLisboa.length > 0,
      configuradoNota: "credencial",
      total: totalTareas,
      respuesta: respuestaLisboa,
      // Lo que se cuenta son los BORRADORES, no las tareas: son lo que espera
      // en la bandeja del dueño. Las tareas pendientes van al final, como
      // «lo que Lisboa tiene por hacer».
      estados: [
        { clave: "pendiente", label: "Por revisar", pill: "bg-amber-100 text-amber-800" },
        { clave: "aprobado", label: "Aprobados sin mandar", pill: "bg-blue-100 text-blue-800" },
        { clave: "editado", label: "Editados", pill: "bg-blue-100 text-blue-800" },
        { clave: "enviado", label: "Mandados", pill: "bg-emerald-100 text-emerald-800" },
        { clave: "rechazado", label: "Rechazados", pill: "bg-rose-100 text-rose-800" },
      ].map((e) => ({ ...e, n: borradores[e.clave] ?? 0 })),
      extra: lisboaPrendida
        ? `${tareas.pendiente ?? 0} tareas por atender · firma ${firma} · tope ${tope}`
        : "Apagada: su API responde 503 y no escribe nada",
      // Todavía no hay pantalla que filtre borradores por estado: esa es la
      // bandeja de aprobación, y llega con el PR5. Hasta entonces las píldoras
      // informan pero no llevan a ningún lado.
      filtrable: false,
    },
  ]

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="font-sans text-2xl font-bold text-foreground">Agentes</h1>
        <p className="mt-1 text-sm text-muted-foreground">La máquina del diagnóstico: quién está trabajando, cuánto tarda y qué requiere tu atención.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {agentes.map((a) => (
          <section key={a.nombre} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-foreground">{a.nombre}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">{a.papel}</p>
              </div>
              <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", a.configurado ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800")}>
                {a.configurado ? "conectado" : `sin ${a.configuradoNota}`}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {a.estados.filter((e) => e.n > 0).map((e) =>
                a.filtrable ? (
                  <Link key={e.clave} href={`${a.href}?estado=${e.clave}`} className={cn("rounded-full px-2.5 py-1 text-xs font-medium hover:opacity-80", e.pill)}>
                    {e.label} · {e.n}
                  </Link>
                ) : (
                  <span key={e.clave} className={cn("rounded-full px-2.5 py-1 text-xs font-medium", e.pill)}>
                    {e.label} · {e.n}
                  </span>
                ),
              )}
              {a.total === 0 && <span className="text-xs text-muted-foreground">Sin encargos todavía.</span>}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
              <span>{a.total} encargos · respuesta típica <b className="text-foreground">{a.respuesta}</b>{a.extra && <> · {a.extra}</>}</span>
              <Link href={a.href} className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap font-medium text-primary hover:underline">
                Ver todo <CaretRight className="h-3 w-3" />
              </Link>
            </div>
          </section>
        ))}
      </div>

      {/* Interruptores: el único lugar donde se opera la máquina */}
      <section className="mt-6 rounded-xl border border-border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold text-card-foreground">Interruptores</h2>
        <div className="grid gap-3 lg:grid-cols-2">
          <Interruptor
            etiqueta="Encargo a Estocolmo"
            prendido={encargoAuto}
            textoOn="Automático: al llegar la visita, la conciliación sale sola."
            textoOff="A mano: sólo con el script o el botón de reenviar."
            accion={alternarEncargoAction}
            boton={encargoAuto ? "Pasar a mano" : "Volver a automático"}
          />
          <Interruptor
            etiqueta="Publicación del resultado"
            prendido={publicacionAuto}
            textoOn="Automática: lo que contesta Estocolmo se publica al llegar."
            textoOff="Con tu aprobación: cada resultado espera tu botón."
            accion={alternarPublicacionAction}
            boton={publicacionAuto ? "Pedir mi aprobación" : "Volver a automática"}
          />
          <Interruptor
            etiqueta="Seguimiento de Lisboa"
            prendido={lisboaPrendida}
            textoOn="Prendida: puede leer fichas y dejar borradores para tu revisión. Ninguno se manda solo."
            textoOff="Apagada: su API responde 503. El modo manual (pegarle la ficha) sigue funcionando."
            accion={alternarLisboaAction}
            boton={lisboaPrendida ? "Apagar" : "Prender"}
          />
        </div>
      </section>

      {/* Lo que requiere atención, de los tres */}
      {(atencionVisitas.length > 0 || atencionValidaciones.length > 0 || senalesAbiertas.length > 0) && (
        <section className="mt-6 rounded-xl border border-border bg-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-card-foreground">Requiere tu atención</h2>
          <ul className="divide-y divide-border">
            {atencionVisitas.map((v) => {
              const negocio = (v.entrada as { negocio?: string } | null)?.negocio ?? "(sin nombre)"
              return (
                <li key={v.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-foreground">
                    <span className={cn("mr-2 rounded-full px-2 py-0.5 text-[10px] font-medium", ESTADO_PILL[v.estado] ?? "bg-muted")}>{ESTADO_LABEL[v.estado] ?? v.estado}</span>
                    Visita · {negocio}
                  </span>
                  <Link href={`/admin/visitas/${v.id}`} className="shrink-0 text-xs font-medium text-primary hover:underline">{fechaHora(v.created_at)} →</Link>
                </li>
              )
            })}
            {atencionValidaciones.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-foreground">
                  <span className={cn("mr-2 rounded-full px-2 py-0.5 text-[10px] font-medium", estadoValidacion(v.estado).cls)}>{estadoValidacion(v.estado).label}</span>
                  Validación · {v.lead ? v.lead.nombre_negocio || v.lead.nombre : "(sin lead)"}
                </span>
                <Link href={`/admin/validaciones/${v.id}`} className="shrink-0 text-xs font-medium text-primary hover:underline">{fechaHora(v.created_at)} →</Link>
              </li>
            ))}
            {/* Las señales de Lisboa: lo que vio y no pudo resolver sola. */}
            {senalesAbiertas.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-foreground">
                  <span className="mr-2 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-medium text-violet-800">{ETIQUETA_SENAL[s.tipo] ?? s.tipo}</span>
                  Lisboa · {s.contacto_id ? negociosDeSenales[s.contacto_id] ?? "(contacto borrado)" : "sin contacto"} — {s.detalle}
                </span>
                {s.contacto_id && negociosDeSenales[s.contacto_id] ? (
                  <Link
                    href={`/admin/contactos?buscar=${encodeURIComponent(negociosDeSenales[s.contacto_id])}`}
                    className="shrink-0 text-xs font-medium text-primary hover:underline"
                  >
                    {fechaHora(s.created_at)} →
                  </Link>
                ) : (
                  <span className="shrink-0 text-xs text-muted-foreground">{fechaHora(s.created_at)}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
