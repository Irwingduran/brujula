"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import useSWR from "swr"
import { ACCIONES, ETAPAS, type ContactoInput } from "@/lib/comercial/contracts"
import { fetcher } from "@/lib/swr-fetcher"

type Contacto = Omit<ContactoInput, "nota" | "tipo" | "request_id"> & { id: string }
type Detalle = Contacto & {
  eventos: { id: string; tipo: string; nota: string; created_at: string; estado: Partial<Contacto> }[]
  lead: { id: string; diagnostico_v2: unknown; diagnostico_ia: unknown; llamada_solicitada_at: string | null } | null
  wizard_session: { paso_actual: number; updated_at: string; purge_at: string } | null
}
const fecha = (v: string | null) => v ? new Date(v).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) : "Sin fecha"
const local = (v: string | null) => v ? new Date(new Date(v).getTime() - new Date(v).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""
const iso = (v: string) => v ? new Date(v).toISOString() : null
const inputClass = "w-full rounded-md border border-input bg-background p-2 text-sm"

function nuevo(): ContactoInput {
  return { nombre: "", negocio: "", origen: "", email: null, telefono: null, canal: "sin_canal", etapa: "contacto_inicial", siguiente_accion: "", siguiente_tipo: "interna", siguiente_fecha: null, llamada_confirmada_at: null, lead_id: null, wizard_session_id: null, nota: "", tipo: "registro", request_id: crypto.randomUUID(), version: 0, nombre_contacto: null, trato: null, origen_tipo: null, evento_nombre: null, zona_horaria: null, horario_preferido: null }
}

export function ContactosPanel({ initialSearch = "" }: { initialSearch?: string }) {
  const { data, error, mutate } = useSWR<Contacto[]>("/api/admin/contactos", fetcher)
  const [busqueda, setBusqueda] = useState(initialSearch)
  const [filtro, setFiltro] = useState(initialSearch ? "todos" : "activos")
  const [seleccion, setSeleccion] = useState<Detalle | "nuevo" | null>(null)
  const [mensaje, setMensaje] = useState("")
  async function abrir(id: string) {
    try { setMensaje(""); setSeleccion(await fetcher(`/api/admin/contactos/${id}`)) }
    catch (e) { setMensaje((e as Error).message) }
  }
  const visibles = (data ?? []).filter(c => {
    const terminal = ["cerrado", "declinado"].includes(c.etapa)
    return `${c.nombre} ${c.negocio} ${c.email ?? ""} ${c.telefono ?? ""} ${c.origen}`.toLowerCase().includes(busqueda.toLowerCase()) &&
      (filtro === "todos" || filtro === "activos" && !terminal || filtro === "vencidos" && !terminal && c.siguiente_fecha && new Date(c.siguiente_fecha) < new Date() || filtro === "cerrados" && terminal)
  })
  return <div className="space-y-5">
    <div className="flex flex-wrap gap-3">
      <input aria-label="Buscar contactos" placeholder="Buscar persona, negocio, correo u origen" className={`${inputClass} max-w-md`} value={busqueda} onChange={e => setBusqueda(e.target.value)} />
      <select aria-label="Filtrar contactos" className={`${inputClass} max-w-48`} value={filtro} onChange={e => setFiltro(e.target.value)}>
        <option value="activos">Activos</option><option value="vencidos">Acciones vencidas</option><option value="cerrados">Cerrados</option><option value="todos">Todos</option>
      </select>
      <button className="rounded-md bg-primary px-4 py-2 text-primary-foreground" onClick={() => setSeleccion("nuevo")}>Registrar contacto</button>
    </div>
    {(error || mensaje) && <p role="alert" className="text-red-700">{mensaje || error.message}</p>}
    {!data && !error && <p>Cargando contactos…</p>}
    {data && <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-left text-sm"><thead className="bg-muted"><tr>{["Persona / negocio", "Origen y canal", "Etapa", "Siguiente acción", "Fecha"].map(v => <th key={v} className="p-3">{v}</th>)}</tr></thead>
        <tbody>{visibles.map(c => <tr key={c.id} className="border-t align-top">
          <td className="p-3"><button className="font-semibold text-primary underline" onClick={() => abrir(c.id)}>{c.nombre}</button><p>{c.negocio}</p></td>
          <td className="p-3">{c.origen}<p className="text-muted-foreground">{c.canal === "sin_canal" ? "Sin canal disponible" : c.canal}</p></td>
          <td className="p-3">{ETAPAS[c.etapa]}</td><td className="p-3">{c.siguiente_accion || "Seguimiento cerrado"}</td>
          <td className="p-3">{c.siguiente_fecha ? fecha(c.siguiente_fecha) : "—"}{c.siguiente_fecha && new Date(c.siguiente_fecha) < new Date() && <p className="font-medium text-amber-700">Vencida</p>}</td>
        </tr>)}</tbody></table>
      {!visibles.length && <p className="p-5 text-muted-foreground">No hay contactos en esta vista. Las visitas de negocios y los diagnósticos existentes no se convierten en contactos automáticamente.</p>}
    </div>}
    {seleccion && <Editor key={seleccion === "nuevo" ? "nuevo" : `${seleccion.id}:${seleccion.version}`} contacto={seleccion === "nuevo" ? null : seleccion} onClose={() => setSeleccion(null)} onSave={c => { setSeleccion(c); void mutate() }} />}
  </div>
}

function Editor({ contacto, onClose, onSave }: { contacto: Detalle | null; onClose: () => void; onSave: (c: Detalle) => void }) {
  const [form, setForm] = useState<ContactoInput>(() => contacto ? {
    ...nuevo(), ...Object.fromEntries(Object.keys(nuevo()).filter(k => k in contacto).map(k => [k, contacto[k as keyof Contacto]])),
    nota: "", tipo: "nota", request_id: crypto.randomUUID(),
  } : nuevo())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [posibleDuplicado, setPosibleDuplicado] = useState(false)
  const [query, setQuery] = useState("")
  const [selectedLabel, setSelectedLabel] = useState("")
  const [refs, setRefs] = useState<{ leads: { id: string; nombre: string; email: string }[]; borradores: { id: string; nombre: string | null; email: string | null; paso_actual: number }[] } | null>(null)
  function field<K extends keyof ContactoInput>(key: K, value: ContactoInput[K]) { setForm(f => ({ ...f, [key]: value })) }
  async function guardar(e?: FormEvent, confirmarDuplicado = false) {
    e?.preventDefault(); setBusy(true); setError(""); setPosibleDuplicado(false)
    try {
      const datos = confirmarDuplicado ? { ...form, confirmar_duplicado: true } : form
      const r = await fetch(`/api/admin/contactos${contacto ? `/${contacto.id}` : ""}`, { method: contacto ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos) })
      const body = await r.json()
      if (!r.ok) { setPosibleDuplicado(body.code === "posible_duplicado"); throw new Error(body.error) }
      onSave(body)
    } catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  }
  const terminal = ["cerrado", "declinado"].includes(form.etapa)
  const diagnostico = contacto?.lead ? (contacto.lead.diagnostico_v2 || contacto.lead.diagnostico_ia ? "Completo: revisa los hallazgos en el detalle" : "Formulario completo; resultado en preparación") : contacto?.wizard_session ? `Incompleto · paso guardado ${contacto.wizard_session.paso_actual}` : "Sin diagnóstico vinculado"
  return <section className="rounded-lg border bg-card p-5">
    <div className="flex justify-between gap-4"><h2 className="text-lg font-semibold">{contacto ? `Seguimiento de ${contacto.nombre}` : "Primer contacto"}</h2><button onClick={onClose} className="text-sm underline">Cerrar detalle</button></div>
    <form onSubmit={guardar} className="mt-4 space-y-5">
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {([ ["nombre", "Persona"], ["negocio", "Negocio"], ["origen", "Origen / evento"], ["email", "Correo (opcional)"], ["telefono", "Teléfono (opcional)"] ] as const).map(([key, label]) => <label key={key} className="text-sm">{label}<input className={inputClass} type={key === "email" ? "email" : key === "telefono" ? "tel" : "text"} required={["nombre", "negocio", "origen"].includes(key)} maxLength={key === "email" ? 254 : 200} value={form[key] ?? ""} onChange={e => field(key, e.target.value)} /></label>)}
        {([ ["nombre_contacto", "A quién se le escribe (opcional)"], ["evento_nombre", "Nombre del evento (opcional)"], ["horario_preferido", "Horario que prefiere (opcional)"] ] as const).map(([key, label]) => <label key={key} className="text-sm">{label}<input className={inputClass} type="text" maxLength={200} value={form[key] ?? ""} onChange={e => field(key, e.target.value || null)} /></label>)}
        <label className="text-sm">Cómo se le habla<select className={inputClass} value={form.trato ?? ""} onChange={e => field("trato", (e.target.value || null) as ContactoInput["trato"])}><option value="">Como diga el ajuste general</option><option value="tu">De tú</option><option value="usted">De usted</option></select></label>
        <label className="text-sm">De dónde salió<select className={inputClass} value={form.origen_tipo ?? ""} onChange={e => field("origen_tipo", (e.target.value || null) as ContactoInput["origen_tipo"])}><option value="">Sin clasificar</option><option value="web">Web</option><option value="evento">Evento</option><option value="referido">Referido</option></select></label>
        <label className="text-sm">Zona horaria<select className={inputClass} value={form.zona_horaria ?? ""} onChange={e => field("zona_horaria", e.target.value || null)}><option value="">Sin definir</option>{["America/Mexico_City", "America/Tijuana", "America/Cancun", "America/Monterrey", "America/Hermosillo"].map(z => <option key={z} value={z}>{z.replace("America/", "").replaceAll("_", " ")}</option>)}</select></label>
        <label className="text-sm">Canal disponible<select className={inputClass} value={form.canal} onChange={e => field("canal", e.target.value as ContactoInput["canal"])}>{Object.entries({ sin_canal: "Sin canal", email: "Correo", whatsapp: "WhatsApp", telefono: "Teléfono", presencial: "Presencial" }).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-sm">Etapa<select className={inputClass} value={form.etapa} onChange={e => {
          const etapa = e.target.value as ContactoInput["etapa"]
          setForm(f => ({ ...f, etapa, ...(["cerrado", "declinado"].includes(etapa) ? { siguiente_accion: null, siguiente_tipo: null, siguiente_fecha: null } : ["pausado", "intervencion_humana"].includes(etapa) ? { siguiente_tipo: "interna" as const, siguiente_accion: etapa === "pausado" ? "Revisar seguimiento en pausa" : "Revisar intervención necesaria" } : etapa === "videollamada_confirmada" ? { siguiente_tipo: "preparar" as const, siguiente_accion: "Preparar videollamada" } : {}) }))
        }}>{Object.entries(ETAPAS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-sm">Fecha y hora de videollamada confirmada<input type="datetime-local" className={inputClass} value={local(form.llamada_confirmada_at)} required={form.etapa === "videollamada_confirmada"} onChange={e => field("llamada_confirmada_at", iso(e.target.value))} /><span className="text-xs text-muted-foreground">Sólo si la reserva fue verificada. Describe la confirmación en la nota.</span></label>
      </fieldset>
      <fieldset disabled={busy || terminal} className="grid gap-4 rounded-lg bg-muted/40 p-4 sm:grid-cols-3">
        <legend className="text-sm font-semibold">{terminal ? "Se cancelará la siguiente acción" : "Siguiente acción"}</legend>
        <label className="text-sm">Tipo<select className={inputClass} value={form.siguiente_tipo ?? ""} onChange={e => field("siguiente_tipo", e.target.value as ContactoInput["siguiente_tipo"])}><option value="">Selecciona</option>{Object.entries(ACCIONES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-sm">Qué hay que hacer<input className={inputClass} required={!terminal} maxLength={200} value={form.siguiente_accion ?? ""} onChange={e => field("siguiente_accion", e.target.value)} /></label>
        <label className="text-sm">Fecha y hora<input className={inputClass} type="datetime-local" required={!terminal} value={local(form.siguiente_fecha)} onChange={e => field("siguiente_fecha", iso(e.target.value))} /><span className="text-xs text-muted-foreground">Hora local de este dispositivo.</span></label>
      </fieldset>
      <div className="space-y-2 rounded-lg border p-4 text-sm">
        <p className="font-semibold">Diagnóstico: {diagnostico}</p>
        {contacto?.lead && <Link className="text-primary underline" href={`/admin/leads/${contacto.lead.id}`}>Abrir resultado, hallazgos y briefing</Link>}
        {contacto?.lead?.llamada_solicitada_at && <p>Solicitud de llamada: {fecha(contacto.lead.llamada_solicitada_at)}. Esto no confirma una reserva.</p>}
        {contacto?.wizard_session && <p>Último avance: {fecha(contacto.wizard_session.updated_at)}. El borrador vence el {fecha(contacto.wizard_session.purge_at)}; el contacto y su historial se conservan.</p>}
        {!contacto?.lead_id && !contacto?.wizard_session_id && <>
          <p>Busca por nombre o correo y verifica la persona antes de vincular. Los borradores se reanudan desde el dispositivo original; aquí se consulta su avance.</p>
          <div className="flex gap-2"><input aria-label="Buscar diagnóstico" className={inputClass} value={query} onChange={e => setQuery(e.target.value)} placeholder="Nombre o correo del diagnóstico" /><button type="button" disabled={query.trim().length < 2 || busy} className="underline disabled:opacity-50" onClick={async () => { try { setRefs(await fetcher(`/api/admin/contactos/referencias?q=${encodeURIComponent(query)}`)) } catch (e) { setError((e as Error).message) } }}>Buscar</button></div>
          {refs && <div className="space-y-2">{refs.leads.map(r => <button type="button" className="block text-left underline" key={r.id} onClick={() => { field("lead_id", r.id); field("wizard_session_id", null); setSelectedLabel(`Resultado de ${r.nombre} · ${r.email}`) }}>Vincular resultado: {r.nombre} · {r.email}</button>)}{refs.borradores.map(r => <button type="button" className="block text-left underline" key={r.id} onClick={() => { field("wizard_session_id", r.id); field("lead_id", null); setSelectedLabel(`Borrador de ${r.nombre || "Sin nombre"} · ${r.email || "Sin correo"}`) }}>Vincular borrador: {r.nombre || "Sin nombre"} · {r.email || "Sin correo"} · paso {r.paso_actual}</button>)}{!refs.leads.length && !refs.borradores.length && <p>No se encontraron diagnósticos disponibles.</p>}</div>}
          {(form.lead_id || form.wizard_session_id) && <p role="status">Vínculo seleccionado: {selectedLabel}. Se aplicará al guardar. <button type="button" className="underline" onClick={() => { field("lead_id", null); field("wizard_session_id", null) }}>Quitar selección</button></p>}
        </>}
      </div>
      <fieldset disabled={busy} className="space-y-3">
        {contacto && <label className="block text-sm">Qué ocurrió<select className={`${inputClass} max-w-sm`} value={form.tipo} onChange={e => field("tipo", e.target.value as ContactoInput["tipo"])}><option value="nota">Nota de seguimiento</option><option value="respuesta">Respondió el contacto</option><option value="accion_completada">Acción completada</option><option value="cambio">Cambio de etapa o siguiente paso</option></select></label>}
        <label className="block text-sm">Nota para el historial<textarea required maxLength={4000} rows={3} className={inputClass} value={form.nota} onChange={e => field("nota", e.target.value)} placeholder="Contexto del encuentro, respuesta, hallazgos, constancia de reserva o resultado del cierre…" /></label>
      </fieldset>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {posibleDuplicado && !contacto && <button type="button" disabled={busy} onClick={() => void guardar(undefined, true)} className="mr-3 rounded-md border px-4 py-2 text-sm disabled:opacity-50">Es otra persona: registrar de todos modos</button>}
      <button disabled={busy} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{busy ? "Guardando…" : contacto ? "Guardar seguimiento" : "Guardar contacto"}</button>
    </form>
    {contacto && <div className="mt-6 space-y-3"><h3 className="font-semibold">Historial</h3>{contacto.eventos.map(e => <article key={e.id} className="rounded-md border p-3 text-sm"><p className="text-xs text-muted-foreground">{fecha(e.created_at)} · {e.tipo.replaceAll("_", " ")}</p><p className="mt-1 whitespace-pre-wrap">{e.nota}</p>{e.estado.etapa && <p className="mt-2 text-muted-foreground">{ETAPAS[e.estado.etapa]} · {e.estado.siguiente_accion || "Sin acción pendiente"}{e.estado.siguiente_fecha ? ` · ${fecha(e.estado.siguiente_fecha)}` : ""}</p>}</article>)}</div>}
  </section>
}
