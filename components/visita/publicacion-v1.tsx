import { ArrowSquareOut } from "@phosphor-icons/react/dist/ssr"
import { cn } from "@/lib/utils"
import { EJE_VISITA_LABEL, TONO_TEXTO, VEREDICTO_PILL } from "@/lib/visitas/admin"
import { fechaVisitaLarga } from "@/lib/presencia/visita"
import { COMO_FUNCIONA } from "@/lib/landing-content"
import { GaleriaCapturas } from "@/components/visita/galeria-capturas"
import type { CriterioPublicado, VisitaPublicada } from "@/lib/visitas/publicar"

/**
 * Renderizador de la versión 1 de una publicación de visita.
 *
 * No deriva nada: todo lo que muestra viene ya resuelto en el documento. Por
 * eso este componente puede quedarse congelado para siempre — cuando el diseño
 * cambie de forma incompatible se escribe un `publicacion-v2` y este sigue
 * sirviendo los enlaces que ya se mandaron.
 */

const EJES_ORDEN = ["enc", "web", "red", "msg", "coh"]

/**
 * Con token va a la entrada que precarga el paso 1 con lo que ya sabemos del
 * negocio, para que no reescriba lo que acabamos de revisar. `?v=` se queda en
 * los dos casos: es la atribución de siempre, la que cruza el lead con esta
 * visita.
 */
function enlaceWizard(token?: string | null, codigoCorto?: string | null) {
  const base = token ? `/diagnostico/visita/${encodeURIComponent(token)}` : "/diagnostico"
  return codigoCorto ? `${base}?v=${encodeURIComponent(codigoCorto)}` : base
}

export function PublicacionV1({
  doc,
  codigoCorto,
  token,
}: {
  doc: VisitaPublicada
  codigoCorto?: string | null
  /** El token con el que se abrió esta página; se reusa para precargar el wizard. */
  token?: string | null
}) {
  const porEje = EJES_ORDEN.map((eje) => ({ eje, criterios: doc.criterios.filter((c) => c.eje === eje) })).filter(
    (g) => g.criterios.length > 0,
  )

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
      <header>
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Revisión desde fuera</p>
        <h1 className="mt-1 font-sans text-3xl font-bold text-foreground">{doc.negocio.nombre}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {[doc.negocio.ciudad, doc.negocio.giro].filter(Boolean).join(" · ")}
          {doc.negocio.ciudad || doc.negocio.giro ? " · " : ""}
          {fechaVisitaLarga(doc.publicado_at)}
        </p>
      </header>

      <section className="mt-8 rounded-xl border border-border bg-card p-6">
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", VEREDICTO_PILL[doc.veredicto.clave])}>
          {doc.veredicto.clave}
        </span>
        <h2 className="mt-3 font-sans text-2xl font-semibold text-foreground">{doc.veredicto.titulo}</h2>

        <dl className="mt-6 grid gap-4 sm:grid-cols-3">
          <Eje etiqueta="¿Te encuentran?" valor={doc.ejes.enc} />
          <Eje etiqueta="¿Te entienden?" valor={doc.ejes.web} />
          <Eje etiqueta="¿Estás vivo?" valor={doc.ejes.red} />
        </dl>
      </section>

      {doc.hallazgos.length > 0 && (
        <section className="mt-8">
          <h2 className="font-sans text-lg font-semibold text-foreground">Lo que vimos</h2>
          <ul className="mt-3 space-y-2">
            {doc.hallazgos.map((h, i) => (
              <li key={i} className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground">
                {h}
              </li>
            ))}
          </ul>
        </section>
      )}

      {porEje.length > 0 && (
        <section className="mt-8">
          <h2 className="font-sans text-lg font-semibold text-foreground">Cómo lo revisamos</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Cada punto se revisó desde fuera, como lo haría un cliente nuevo. El enlace es lo que miramos.
          </p>
          <div className="mt-4 space-y-6">
            {porEje.map(({ eje, criterios }) => (
              <div key={eje}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {EJE_VISITA_LABEL[eje] ?? eje}
                </h3>
                <ul className="mt-2 space-y-3">
                  {criterios.map((c) => (
                    <Criterio key={c.id} criterio={c} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {doc.capturas.length > 0 && (
        <section className="mt-8">
          <h2 className="font-sans text-lg font-semibold text-foreground">Capturas ({doc.capturas.length})</h2>
          <p className="mt-1 text-sm text-muted-foreground">Lo que salió en pantalla el día de la revisión.</p>
          <GaleriaCapturas capturas={doc.capturas} />
        </section>
      )}

      {/* El paso siguiente. `?v=` es el parámetro de atribución que ya existe:
          cuando el negocio llena el wizard, su lead se cruza solo con esta
          visita y el diagnóstico retoma lo que vimos en vez de empezar de
          cero. Las promesas salen de COMO_FUNCIONA.gratis para que no se
          desincronicen de la landing. */}
      <section className="mt-10 rounded-xl border border-border bg-card p-6">
        <h2 className="font-sans text-lg font-semibold text-foreground">Esto es sólo lo que se ve desde fuera</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Lo revisamos sin entrar a tu negocio: no sabemos nada de tus ventas, tus procesos ni tus herramientas. El
          diagnóstico completo mira hacia dentro y te dice qué conviene arreglar primero, en tus palabras.
        </p>
        <a
          href={enlaceWizard(token, codigoCorto)}
          className="mt-4 inline-flex items-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
        >
          {COMO_FUNCIONA.cta}
        </a>
        <p className="mt-2.5 text-xs text-muted-foreground">{COMO_FUNCIONA.gratis.join(" · ")}</p>
      </section>

      <footer className="mt-10 border-t border-border pt-5 text-xs text-muted-foreground">
        Revisión hecha por Brújula el {fechaVisitaLarga(doc.publicado_at)}. Es una lectura desde fuera: lo que
        cualquiera ve de tu negocio en internet, sin entrar a tus sistemas.
      </footer>
    </main>
  )
}

function Eje({ etiqueta, valor }: { etiqueta: string; valor: number }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <span className="font-sans text-2xl font-semibold text-foreground">{valor}%</span>
      </dd>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, valor))}%` }} />
      </div>
    </div>
  )
}

function Criterio({ criterio }: { criterio: CriterioPublicado }) {
  return (
    <li className="rounded-lg border border-border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{criterio.titulo}</p>
      <p className={cn("mt-0.5 text-sm", TONO_TEXTO[criterio.tono as keyof typeof TONO_TEXTO] ?? "text-foreground")}>
        {criterio.linea}
      </p>
      {/* `evidencia.nota` existe en el documento pero no se muestra: la
          escribe el agente como apunte interno de revisión y nadie la redactó
          para que la lea el negocio. Queda en el snapshot para el admin y para
          auditar; mostrarla sería una decisión aparte, con el texto revisado. */}
      {criterio.evidencia?.url && (
        <a
          href={criterio.evidencia.url}
          target="_blank"
          rel="noreferrer"
          className="mt-1.5 inline-flex max-w-full items-center gap-1 truncate text-xs text-primary hover:underline"
        >
          {criterio.evidencia.url.replace(/^https?:\/\//, "")}
          <ArrowSquareOut className="h-3 w-3 shrink-0" />
        </a>
      )}
    </li>
  )
}
