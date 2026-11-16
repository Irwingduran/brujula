import Link from "next/link"
import { Logo } from "@/components/shared/logo"

const ENLACES = [
  { href: "/diagnostico", texto: "Diagnóstico" },
  { href: "/soluciones", texto: "Soluciones" },
  { href: "/privacidad", texto: "Aviso de privacidad" },
  { href: "mailto:hola@somosbrujula.com.mx", texto: "hola@somosbrujula.com.mx" },
] as const

/**
 * Pie compartido por la landing, el resultado, el aviso de privacidad y la
 * página 404. Sólo lo que alguien busca al llegar aquí: qué es Brújula en
 * una línea, los enlaces y el correo. Usa la misma escala de grises que la
 * landing, no los tokens de shadcn.
 */
export function Footer() {
  return (
    <footer className="border-t border-gray-100 bg-white px-5 py-12 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-gray-500">
            Diagnóstico digital gratuito para pymes en México: qué arreglar primero y qué no comprar todavía.
          </p>
        </div>

        <nav aria-label="Pie de página" className="flex flex-col gap-3 text-sm md:items-end">
          <ul className="flex flex-col gap-1 sm:flex-row sm:gap-6">
            {ENLACES.map((enlace) => (
              <li key={enlace.href}>
                <Link
                  href={enlace.href}
                  className="inline-flex min-h-11 items-center text-gray-600 transition-colors hover:text-gray-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
                >
                  {enlace.texto}
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-xs text-gray-500">© {new Date().getFullYear()} Brújula</p>
        </nav>
      </div>
    </footer>
  )
}
