import type { Metadata } from "next"

export const metadata: Metadata = {
  // La marca la agrega la plantilla `%s | Brújula` del layout raíz.
  title: "Admin",
  description: "Panel de administracion de leads y pipeline.",
  /** Panel interno: nunca debe aparecer en buscadores. */
  robots: {
    index: false,
    follow: false,
  },
}

// Este layout cubre también /admin/login, que tiene que poder verse sin
// sesión. El cascarón del panel y la exigencia de sesión viven en
// app/admin/(panel)/layout.tsx; el grupo entre paréntesis no cambia las URLs.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
