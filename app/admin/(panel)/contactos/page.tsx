import { ContactosPanel } from "@/components/admin/contactos-panel"

export default async function ContactosPage({ searchParams }: { searchParams: Promise<{ buscar?: string }> }) {
  const { buscar } = await searchParams
  return <div className="p-6 lg:p-8">
    <h1 className="text-2xl font-bold">Contactos y seguimiento</h1>
    <p className="mt-2 mb-6 text-sm text-muted-foreground">Registra el primer encuentro, conserva la conversación y decide el siguiente paso. El seguimiento se realiza manualmente; este panel no envía mensajes.</p>
    <ContactosPanel initialSearch={buscar ?? ""} />
  </div>
}
