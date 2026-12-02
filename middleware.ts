import { withAuth } from "next-auth/middleware"
import { NextResponse, type NextRequest } from "next/server"
import { getToken } from "next-auth/jwt"

// El límite de intentos de login NO vive aquí. Este middleware solo cubre
// /admin/:path*, y el login de verdad es POST /api/auth/callback/credentials,
// que no entra en ese matcher: el bloque que limitaba POST /admin/login nunca
// se ejecutaba. Ahora se aplica dentro de authorize()
// (app/api/auth/[...nextauth]/route.ts), con cupo por IP y por cuenta.

// ============================================
// Logging de accesos
// ============================================
function logAccess(req: NextRequest, status: string) {
  const timestamp = new Date().toISOString()
  const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown"
  const path = req.nextUrl.pathname
  const method = req.method
  
  console.log(`[${timestamp}] [ADMIN] ${method} ${path} - IP: ${ip} - ${status}`)
}

// ============================================
// Middleware principal
// ============================================
export default withAuth(
  async function middleware(req) {
    const path = req.nextUrl.pathname
    const isLoginPage = path === "/admin/login"

    // Obtener token para verificar autenticación
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })

    // Aquí ya NO se saca del login a quien trae token (M-1). El middleware
    // solo puede comprobar la firma, no si el usuario sigue activo, así que
    // sacaba del login a un usuario desactivado y lo devolvía al panel, que a
    // su vez lo mandaba al login: bucle. Esa decisión vive ahora en
    // app/admin/login/page.tsx, que sí puede preguntarle a la base.

    // Logging de acceso exitoso
    if (token) {
      logAccess(req, "AUTHENTICATED")
    } else if (isLoginPage) {
      logAccess(req, "LOGIN_PAGE")
    }
    
    // Las cabeceras de seguridad ya se aplican globalmente en next.config.mjs.
    return NextResponse.next()
  },
  {
    callbacks: {
      authorized: ({ token, req }) => {
        const path = req.nextUrl.pathname
        const isLoginPage = path === "/admin/login"
        const isApiAuth = path.startsWith("/api/auth")
        
        // Permitir rutas de autenticación y login sin token
        if (isLoginPage || isApiAuth) {
          return true
        }
        
        // Para otras rutas admin, requerir autenticación
        return !!token
      },
    },
    pages: {
      signIn: "/admin/login",
    },
  }
)

// ============================================
// Rutas protegidas
// ============================================
export const config = {
  matcher: [
    // Proteger solo rutas admin
    "/admin/:path*",
  ],
}
