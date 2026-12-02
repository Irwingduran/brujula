import NextAuth, { type AuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { compare } from "bcryptjs"
import { prisma } from "@/lib/prisma"
import {
  CUPOS_LOGIN,
  esIpConocida,
  hayAlmacenDeLimites,
  limitAdminLogin,
  puedeIntentarLogin,
  registrarFalloLogin,
  registrarLoginExitoso,
} from "@/lib/rate-limit"
import {
  contarEnMemoria,
  decidirLogin,
  emergenciaPrendida,
  esProduccion,
  llaveDeEmail,
  llaveDeIp,
  olvidarEnMemoria,
  type EstadoLimitador,
} from "@/lib/auth/login-limite"

/** La IP que puso el proxy, con el mismo criterio que lib/http/client-ip.ts. */
function ipDelIntento(req?: { headers?: Record<string, string | string[] | undefined> }) {
  const crudo = req?.headers?.["x-forwarded-for"] ?? req?.headers?.["x-real-ip"]
  const valor = Array.isArray(crudo) ? crudo[0] : crudo
  return valor?.split(",")[0]?.trim() || "127.0.0.1"
}

/**
 * Pregunta al limitador y traduce lo que pasó a un estado que `decidirLogin`
 * entienda, distinguiendo «no hay almacén» de «se pasó del cupo».
 */
async function estadoDelLimite(
  consulta: () => Promise<{ success: boolean }>,
  llaveEnMemoria: string,
  tope: number,
  ventanaMs: number,
): Promise<EstadoLimitador> {
  if (!hayAlmacenDeLimites()) return { tipo: "sin_configurar" }
  try {
    const { success } = await consulta()
    return success ? { tipo: "permitido" } : { tipo: "excedido" }
  } catch (error) {
    // Upstash caído: se cuenta en memoria para frenar un bucle dentro de esta
    // instancia, pero no se deja a nadie fuera por una caída de terceros.
    console.error("[login] El limitador no respondió; se usa el respaldo en memoria:", error)
    const { excedido } = contarEnMemoria(llaveEnMemoria, tope, ventanaMs)
    return excedido ? { tipo: "excedido" } : { tipo: "fallo" }
  }
}

export const authOptions: AuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credenciales",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) return null

        // Freno de fuerza bruta. Va ANTES de tocar la base: hasta el PR A lo
        // único que frenaba un ataque era el costo de bcrypt, porque el
        // limitador del middleware se aplicaba a POST /admin/login y el login
        // de verdad pasa por POST /api/auth/callback/credentials.
        //
        // Dos niveles (M-2): el cupo duro es por correo+IP, así que quien
        // falla se bloquea a sí mismo y no al dueño. El global por correo pone
        // techo a los intentos de una cuenta repartidos entre muchas IPs, y al
        // agotarse solo deja entrar a las IPs desde las que ya se entró bien.
        const ip = ipDelIntento(req as Parameters<typeof ipDelIntento>[0])
        const llaveCorreo = llaveDeEmail(credentials.email)
        const llaveIp = llaveDeIp(ip)
        const llaveCorreoIp = `${llaveCorreo}:${llaveIp}`
        const produccion = esProduccion()
        const emergencia = emergenciaPrendida()

        /** Aplica la política de configuración y corta si toca. */
        const revisar = (estado: EstadoLimitador, cual: string) => {
          const veredicto = decidirLogin({ produccion, estado, emergencia })
          if (veredicto === "error_config") {
            console.error(
              "[login] Sin almacén de límites en producción se rechaza el acceso al panel. " +
                "Configura UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN, o pon " +
                "ADMIN_LOGIN_SIN_REDIS=permitir como salida de emergencia.",
            )
            throw new Error("RATE_LIMIT_NO_CONFIGURADO")
          }
          if (veredicto === "negar") {
            // Nunca el correo ni la IP: solo qué cupo se activó.
            console.warn(`[login] Intento rechazado por límite (${cual}).`)
            throw new Error("RATE_LIMITED")
          }
        }

        // 1) Por IP. Si esta niega, se corta aquí y no se toca nada del correo:
        //    un intento que la IP ya rechazó no debe gastar cupo de la cuenta.
        revisar(
          await estadoDelLimite(
            () => limitAdminLogin(ip),
            `ip:${llaveIp}`,
            CUPOS_LOGIN.porIpPorMinuto,
            60_000,
          ),
          "ip",
        )

        // 2) Por cuenta, solo lectura: un intento gasta cupo únicamente si falla.
        revisar(
          await estadoDelLimite(
            async () => {
              const conocida = await esIpConocida(llaveCorreo, llaveIp)
              const r = await puedeIntentarLogin(llaveCorreoIp, llaveCorreo, conocida)
              return { success: r.permitido }
            },
            `correo-ip:${llaveCorreoIp}`,
            CUPOS_LOGIN.fallosPorCorreoIp,
            15 * 60_000,
          ),
          "cuenta",
        )

        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        })

        /** Cualquier fallo cuesta lo mismo: no se distingue si la cuenta existe. */
        const fallo = async () => {
          try {
            await registrarFalloLogin(llaveCorreoIp, llaveCorreo)
          } catch (error) {
            console.error("[login] No se pudo registrar el intento fallido:", error)
          }
          contarEnMemoria(`correo-ip:${llaveCorreoIp}`, CUPOS_LOGIN.fallosPorCorreoIp, 15 * 60_000)
          return null
        }

        if (!user || !user.active) return fallo()

        const isValid = await compare(credentials.password, user.password_hash)
        if (!isValid) return fallo()

        // Entró bien: no consume cupo de fallos, se olvidan los de esta IP para
        // esta cuenta, y la IP queda marcada como conocida.
        try {
          await registrarLoginExitoso(llaveCorreoIp, llaveCorreo, llaveIp)
        } catch (error) {
          console.error("[login] No se pudo registrar el acceso correcto:", error)
        }
        olvidarEnMemoria(`correo-ip:${llaveCorreoIp}`)

        await prisma.user.update({
          where: { id: user.id },
          data: { last_login_at: new Date() },
        })

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        }
      },
    }),
  ],
  pages: {
    signIn: "/admin/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60,
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.role = (user as { role: string }).role
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.user.role = token.role as string
      }
      return session
    },
  },
}

const handler = NextAuth(authOptions)

export { handler as GET, handler as POST }
