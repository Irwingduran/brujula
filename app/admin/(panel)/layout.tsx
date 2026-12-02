import { AdminSidebar } from "@/components/admin/admin-sidebar"
import { exigirSesionAdmin } from "@/lib/auth/require-admin"
import { estadoEntorno } from "@/lib/auth/entorno-login.mjs"

// Antes este cascarón se dibujaba aunque no hubiera sesión (devolvía
// `children` tal cual) y lo único que protegía el panel era el middleware.
// Ahora, sin sesión vigente, nadie llega a ver nada: ni el menú ni la página.
//
// Ojo: esto NO basta por sí solo. Los layouts no se vuelven a ejecutar en las
// navegaciones del lado del cliente, así que cada página que lee datos llama
// además a `exigirSesionAdmin()`.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const sesion = await exigirSesionAdmin()
  const esSuperadmin = sesion.role === "superadmin"

  // Solo al dueño, y solo si hay algo que avisar: que el freno de intentos del
  // login esté apagado no debería pasar desapercibido. Son variables de
  // entorno, así que no cuesta una consulta más.
  const entorno = esSuperadmin ? estadoEntorno() : null
  const avisoDelFreno = entorno && (entorno.loginSinRedisPermitido || !entorno.upstash)

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <AdminSidebar esSuperadmin={esSuperadmin} />
      <main className="flex-1 overflow-y-auto">
        {avisoDelFreno && (
          <div className="border-b border-amber-300 bg-amber-50 px-6 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <strong className="font-semibold">El freno de intentos del login está apagado por configuración.</strong>{" "}
            {entorno.loginSinRedisPermitido
              ? "Está puesta la salida de emergencia ADMIN_LOGIN_SIN_REDIS; quítala cuando Upstash vuelva."
              : "Falta configurar Upstash, así que nadie puede entrar al panel en producción."}
          </div>
        )}
        {children}
      </main>
    </div>
  )
}
