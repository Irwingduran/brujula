import { ErrorDeAgente, respuestaOk, rutaAgente } from "@/lib/agentes/core/respuesta"
import { armarFicha } from "@/lib/agentes/lisboa/ficha"
import { lisboaActiva } from "@/lib/ajustes"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// GET /api/agentes/v1/clientes/{id}/ficha — lo que Lisboa necesita para
// redactar, y nada más. La minimización vive en lib/agentes/lisboa/ficha.ts:
// de aquí no salen correo, teléfono, score, segmento ni notas internas.
//
// `rutaAgente` envuelve un handler que recibe la petición, así que el `id` se
// saca de la URL en vez del segundo argumento de Next.
export const GET = rutaAgente(
  { agente: "lisboa", permiso: "fichas:read", accion: "lisboa.ficha" },
  async ({ request }) => {
    if (!(await lisboaActiva())) {
      throw new ErrorDeAgente("lisboa_apagada", "El seguimiento de Lisboa está apagado")
    }

    const ficha = await armarFicha(idDeLaRuta(request))
    if (!ficha) throw new ErrorDeAgente("no_encontrado", "Ese cliente no existe")

    // `respuestaOk` pone su propio `version: 1`, así que el de la ficha se
    // omite en vez de duplicarse.
    return respuestaOk(sinVersion(ficha))
  },
)

/** La ficha sin su `version`, que la pone el envoltorio. */
function sinVersion<T extends { version: unknown }>(ficha: T) {
  const copia: Record<string, unknown> = { ...ficha }
  delete copia.version
  return copia
}

/** .../clientes/<id>/ficha */
function idDeLaRuta(request: Request) {
  const partes = new URL(request.url).pathname.split("/").filter(Boolean)
  const i = partes.indexOf("clientes")
  const id = i !== -1 ? partes[i + 1] : undefined
  if (!id) throw new ErrorDeAgente("validacion", "Falta el id del cliente en la ruta")
  return decodeURIComponent(id)
}
