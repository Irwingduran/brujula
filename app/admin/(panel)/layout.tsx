import { AdminSidebar } from "@/components/admin/admin-sidebar"
import { exigirSesionAdmin } from "@/lib/auth/require-admin"

// Antes este cascarón se dibujaba aunque no hubiera sesión (devolvía
// `children` tal cual) y lo único que protegía el panel era el middleware.
// Ahora, sin sesión vigente, nadie llega a ver nada: ni el menú ni la página.
//
// Ojo: esto NO basta por sí solo. Los layouts no se vuelven a ejecutar en las
// navegaciones del lado del cliente, así que cada página que lee datos llama
// además a `exigirSesionAdmin()`.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const sesion = await exigirSesionAdmin()

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <AdminSidebar esSuperadmin={sesion.role === "superadmin"} />
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  )
}
