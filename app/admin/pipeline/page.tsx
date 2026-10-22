import Link from "next/link"
import { PipelineBoard } from "@/components/admin/pipeline-board"

export default function PipelinePage() {
  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="font-sans text-2xl font-bold text-foreground">Pipeline</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vista del estado de los diagnósticos. Los contactos vinculados se gestionan desde Contactos y seguimiento.
        </p>
        <Link href="/admin/contactos" className="mt-2 inline-block text-sm text-primary underline">Registrar contacto y gestionar la siguiente acción</Link>
      </div>

      <PipelineBoard />
    </div>
  )
}
