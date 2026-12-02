import NextAuth, { type AuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { compare } from "bcryptjs"
import { prisma } from "@/lib/prisma"
import {
  hayAlmacenDeLimites,
  limitAdminLogin,
  limitAdminLoginPorEmail,
  reiniciarLoginPorEmail,
} from "@/lib/rate-limit"
import {
  contarEnMemoria,
  decidirLogin,
  emergenciaPrendida,
  esProduccion,
  llaveDeEmail,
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

        // Freno de fuerza bruta. Va ANTES de tocar la base: hasta ahora lo
        // único que frenaba un ataque era el costo de bcrypt, porque el
        // limitador del middleware se aplicaba a POST /admin/login y el login
        // de verdad pasa por POST /api/auth/callback/credentials.
        const ip = ipDelIntento(req as Parameters<typeof ipDelIntento>[0])
        const llave = llaveDeEmail(credentials.email)
        const produccion = esProduccion()
        const emergencia = emergenciaPrendida()

        for (const [estado, cual] of [
          [await estadoDelLimite(() => limitAdminLogin(ip), `ip:${ip}`, 10, 60_000), "ip"],
          [await estadoDelLimite(() => limitAdminLoginPorEmail(llave), `email:${llave}`, 5, 15 * 60_000), "email"],
        ] as const) {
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
            console.warn(`[login] Intento rechazado por límite (${cual}).`)
            throw new Error("RATE_LIMITED")
          }
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email },
        })

        if (!user || !user.active) return null

        const isValid = await compare(credentials.password, user.password_hash)
        if (!isValid) return null

        // Entró bien: que los fallos anteriores no le queden colgando.
        try {
          await reiniciarLoginPorEmail(llave)
        } catch (error) {
          console.error("[login] No se pudo reiniciar el contador del correo:", error)
        }
        olvidarEnMemoria(`email:${llave}`)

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
