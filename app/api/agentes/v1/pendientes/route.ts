import { ErrorDeAgente, respuestaOk, rutaAgente } from "@/lib/agentes/core/respuesta"
import { finDelDiaEnMexico, tareasPendientes } from "@/lib/agentes/lisboa/ficha"
import { lisboaActiva } from "@/lib/ajustes"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const LIMITE_POR_DEFECTO = 50
const LIMITE_MAXIMO = 50

// GET /api/agentes/v1/pendientes — la lista de tareas del día de Lisboa.
//
// El envoltorio ya se encarga del cupo por IP, de autenticar, del cupo del
// agente y de la bitácora: aquí solo queda el interruptor y la consulta.
export const GET = rutaAgente(
  { agente: "lisboa", permiso: "pendientes:read", accion: "lisboa.pendientes" },
  async ({ request }) => {
    if (!(await lisboaActiva())) {
      throw new ErrorDeAgente("lisboa_apagada", "El seguimiento de Lisboa está apagado")
    }

    const params = new URL(request.url).searchParams
    const hasta = fechaDe(params.get("hasta")) ?? finDelDiaEnMexico()
    const limite = limiteDe(params.get("limite"))

    const tareas = await tareasPendientes({ hasta, limite })

    return respuestaOk({ generado_at: new Date().toISOString(), tareas })
  },
)

/** Una fecha ISO del query string, o null si no se entiende. */
function fechaDe(crudo: string | null) {
  if (!crudo) return null
  const fecha = new Date(crudo)
  if (Number.isNaN(fecha.getTime())) {
    throw new ErrorDeAgente("validacion", "El parámetro `hasta` no es una fecha ISO válida")
  }
  return fecha
}

function limiteDe(crudo: string | null) {
  if (!crudo) return LIMITE_POR_DEFECTO
  const valor = Number(crudo)
  if (!Number.isInteger(valor) || valor < 1 || valor > LIMITE_MAXIMO) {
    throw new ErrorDeAgente("validacion", `El parámetro \`limite\` va de 1 a ${LIMITE_MAXIMO}`)
  }
  return valor
}
