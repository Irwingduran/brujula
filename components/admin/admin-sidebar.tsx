"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { signOut } from "next-auth/react"
import { SquaresFour, Columns, Flame, Wrench, UserCircle, BookOpen, Robot, ArrowSquareOut, SignOut } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

type NavItem = { href: string; label: string; icon: typeof SquaresFour; tambien?: string[] }

const NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: SquaresFour },
  // Tres vistas del mismo trabajo (vender): la lista, el tablero y el
  // seguimiento. Una entrada que no compite consigo misma.
  { href: "/admin/leads", label: "Comercial", icon: Columns, tambien: ["/admin/pipeline", "/admin/contactos"] },
  // Agrupa la operación de los agentes (Kioto, Estocolmo y los que vengan):
  // una sola entrada que no crece con cada agente nuevo.
  { href: "/admin/agentes", label: "Agentes", icon: Robot, tambien: ["/admin/visitas", "/admin/validaciones"] },
  { href: "/admin/knowledge", label: "Conocimiento", icon: BookOpen },
  // Lo que se toca poco: catálogo de servicios y usuarios del admin.
  { href: "/admin/servicios", label: "Configuración", icon: Wrench, tambien: ["/admin/usuarios"] },
]

/** Las sub-páginas de Knowledge no tenían navegación: sólo se llegaba a ellas
 *  por las tarjetas del dashboard. Se despliegan al entrar a la sección. */
const SUB_NAV: Record<string, { href: string; label: string }[]> = {
  "/admin/leads": [
    { href: "/admin/leads", label: "Leads" },
    { href: "/admin/pipeline", label: "Pipeline" },
    { href: "/admin/contactos", label: "Seguimiento" },
  ],
  "/admin/servicios": [
    { href: "/admin/servicios", label: "Servicios" },
    { href: "/admin/usuarios", label: "Usuarios" },
  ],
  "/admin/agentes": [
    { href: "/admin/agentes", label: "Resumen" },
    { href: "/admin/visitas", label: "Visitas · Kioto" },
    { href: "/admin/validaciones", label: "Validaciones · Estocolmo" },
  ],
  "/admin/knowledge": [
    { href: "/admin/knowledge", label: "Cobertura" },
    { href: "/admin/knowledge/chunks", label: "Chunks" },
    { href: "/admin/knowledge/review", label: "Revisión" },
    { href: "/admin/knowledge/test", label: "Probar retrieval" },
  ],
}

export function AdminSidebar({ esSuperadmin = false }: { esSuperadmin?: boolean }) {
  const pathname = usePathname()

  // El «Resumen» de agentes son los interruptores de operación y es del dueño.
  // La entrada de Agentes NO se esconde completa: agrupa Visitas y
  // Validaciones, que cualquier admin sí puede usar. Para quien no es dueño
  // apunta a Visitas y se le quita el Resumen del submenú. Esconderlo es
  // cosmético; lo que protege de verdad es el servidor (page.tsx y actions.ts).
  const navItems = esSuperadmin
    ? NAV_ITEMS
    : NAV_ITEMS.map((item) =>
        item.href === "/admin/agentes" ? { ...item, href: "/admin/visitas", tambien: ["/admin/agentes", "/admin/validaciones"] } : item,
      )
  const subNav = esSuperadmin
    ? SUB_NAV
    : { ...SUB_NAV, "/admin/visitas": SUB_NAV["/admin/agentes"].filter((s) => s.href !== "/admin/agentes") }

  return (
    <aside className="flex h-screen w-56 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
      {/* Brand */}
      <div className="flex items-center gap-2 border-b border-sidebar-border px-4 py-4">
        <Image
          src="/logo.png"
          alt="Brújula"
          width={32}
          height={32}
          className="h-8 w-8 rounded-lg object-contain"
          priority
        />
        <span className="font-sans text-base font-semibold text-sidebar-foreground tracking-tight">
          Brújula
        </span>
      </div>

      {/* Nav */}
      <nav className="flex flex-1 flex-col gap-1 px-3 py-4">
        {navItems.map((item) => {
          const isActive = item.href === "/admin"
            ? pathname === "/admin"
            : pathname.startsWith(item.href) || (item.tambien?.some((p) => pathname.startsWith(p)) ?? false)

          const subItems = isActive ? subNav[item.href] : undefined

          return (
            <div key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>

              {subItems && (
                <div className="mt-1 ml-6 flex flex-col gap-0.5 border-l border-sidebar-border pl-3">
                  {subItems.map((sub) => (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      aria-current={(sub.href === item.href ? pathname === sub.href : pathname.startsWith(sub.href)) ? "page" : undefined}
                      className={cn(
                        "rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                        (sub.href === item.href ? pathname === sub.href : pathname.startsWith(sub.href))
                          ? "text-sidebar-accent-foreground"
                          : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                      )}
                    >
                      {sub.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )
        })}

        {/* HOT leads shortcut */}
        <div className="mt-4 border-t border-sidebar-border pt-4">
          <span className="mb-2 block px-3 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/50">
            Acceso rapido
          </span>
          <Link
            href="/admin/leads?seg=HOT"
            className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
          >
            <Flame className="h-4 w-4 text-red-400" />
            Leads HOT
          </Link>
        </div>
      </nav>

      {/* Footer */}
      <div className="border-t border-sidebar-border px-3 py-3 space-y-1">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-md px-3 py-2 text-xs text-sidebar-foreground/50 transition-colors hover:text-sidebar-foreground"
        >
          <ArrowSquareOut className="h-3 w-3" />
          Ver landing page
        </Link>
        <button
          onClick={() => signOut({ callbackUrl: "/admin/login" })}
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs text-sidebar-foreground/50 transition-colors hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <SignOut className="h-3 w-3" />
          Cerrar sesión
        </button>
      </div>
    </aside>
  )
}
