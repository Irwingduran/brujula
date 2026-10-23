import Image from "next/image"
import { EnvelopeSimple } from "@phosphor-icons/react/dist/ssr"
import { DETRAS } from "@/lib/landing-content"
import { Reveal } from "./reveal"

/**
 * Quién está detrás: un retrato y tres renglones en primera persona. Va
 * justo después de "Todavía no" porque ahí la landing acaba de decir qué no
 * te va a vender, y lo siguiente que pregunta el dueño es quién lo dice.
 *
 * Mientras `DETRAS.foto` sea null, el retrato es la inicial sobre violeta
 * claro; al poner la ruta de la foto en public/ se muestra sola.
 */
export function QuienEstaDetras() {
  return (
    <section className="border-t border-gray-100 px-5 py-20 sm:px-6 lg:py-24">
      <Reveal className="mx-auto grid max-w-4xl items-center gap-8 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-12">
        <Retrato />

        <div>
          <h2 className="text-3xl font-bold tracking-[-0.035em] text-gray-950 sm:text-4xl">{DETRAS.titulo}</h2>
          <p className="mt-4 max-w-[60ch] text-lg leading-relaxed text-gray-600">{DETRAS.texto}</p>
          <a
            href={`mailto:${DETRAS.contacto.correo}`}
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-violet-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
          >
            <EnvelopeSimple className="h-4 w-4" weight="bold" aria-hidden="true" />
            {DETRAS.contacto.texto}: {DETRAS.contacto.correo}
          </a>
        </div>
      </Reveal>
    </section>
  )
}

function Retrato() {
  const clases = "aspect-[4/5] w-36 overflow-hidden rounded-2xl sm:w-full"

  if (DETRAS.foto) {
    return (
      <div className={`relative ${clases} bg-gray-100`}>
        <Image
          src={DETRAS.foto}
          alt={`Foto de ${DETRAS.nombre}`}
          fill
          sizes="(min-width: 640px) 176px, 144px"
          className="object-cover"
        />
      </div>
    )
  }

  return (
    <div
      aria-hidden="true"
      className={`${clases} flex items-center justify-center bg-violet-50 text-6xl font-bold tracking-tight text-violet-700 ring-1 ring-violet-200`}
    >
      {DETRAS.nombre.charAt(0)}
    </div>
  )
}
