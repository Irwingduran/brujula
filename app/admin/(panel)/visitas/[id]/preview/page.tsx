import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr"
import { prisma } from "@/lib/prisma"
import { PublicacionV1 } from "@/components/visita/publicacion-v1"
import type { VisitaPublicada } from "@/lib/visitas/publicar"
import { exigirSesionAdmin } from "@/lib/auth/require-admin"

/**
 * El documento publicado tal como lo verá el negocio, pero sin gastar un
 * token. Importa: abrir el enlace real para revisarlo contaría la visita del
 * admin como la primera apertura del negocio, y la medición de aperturas
 * dejaría de servir desde el primer envío.
 *
 * Lee `publicado_json` directo y usa el mismo renderizador que la página
 * pública, así que lo que se ve aquí es exactamente lo que se manda.
 */

export const dynamic = "force-dynamic"

export default async function PreviewPublicacion({ params }: { params: Promise<{ id: string }> }) {
  await exigirSesionAdmin()

  const { id } = await params
  const v = await prisma.visitaAgente.findUnique({
    where: { id },
    select: { visita_externa: { select: { publicado_json: true, codigo_corto: true } } },
  })
  const doc = (v?.visita_externa?.publicado_json as unknown as VisitaPublicada | null) ?? null
  if (!doc) notFound()

  return (
    <div>
      <div className="border-b border-border bg-muted/40 px-5 py-2 text-xs text-muted-foreground">
        <Link href={`/admin/visitas/${id}`} className="inline-flex items-center gap-1 hover:text-primary">
          <ArrowLeft className="h-3.5 w-3.5" /> Volver a la visita
        </Link>
        <span className="ml-3">
          Vista previa (versión {doc.version}). No consume enlace ni cuenta como apertura.
        </span>
      </div>
      {doc.version === 1 ? (
        <PublicacionV1 doc={doc} codigoCorto={v?.visita_externa?.codigo_corto} />
      ) : (
        <p className="p-6 text-sm">Versión {doc.version} sin renderizador.</p>
      )}
    </div>
  )
}
