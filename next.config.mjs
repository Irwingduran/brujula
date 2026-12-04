import { withSentryConfig } from "@sentry/nextjs/config"

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Carpeta de compilación. Es configurable por una razón concreta: Next
  // permite UN solo `next dev` por carpeta de compilación, así que mientras el
  // dueño tiene el suyo abierto en localhost:3000, `pnpm test:api` no podía
  // levantar el suyo («Another next dev server is already running»). Las
  // pruebas usan .next-pruebas (ver tests/support/entorno.mjs) y los dos
  // conviven.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Sin `typescript.ignoreBuildErrors`: el build debe fallar si hay errores
  // de tipos. Estuvo activado y dejó acumular ~35 errores sin que nadie lo
  // notara (ver chore/tsc-limpio).
  images: {
    unoptimized: true,
  },
  poweredByHeader: false,
  // Cabeceras de seguridad para todas las rutas (páginas y /api). El chequeo
  // de sesión de admin sigue viviendo en middleware.ts; esto es defensa
  // adicional independiente de esa lógica (ver docs/tasks/PLAN-MEJORAS-APP.md #2).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
        ],
      },
    ]
  },
  // Se inyecta al build: el paso 1 sólo pide nombre/ciudad del negocio cuando
  // el servidor sí puede buscarlo en Google (GOOGLE_PLACES_API_KEY presente).
  // Sin clave, la presencia exterior se calcula únicamente con el sitio web.
  env: {
    NEXT_PUBLIC_PRESENCIA_GOOGLE: process.env.GOOGLE_PLACES_API_KEY ? "1" : "",
  },
  async redirects() {
    return [
      // URL corta para escribir a mano desde la tarjeta impresa de la expo.
      // El cupón se conserva en ?cupon= y lo captura <OrigenCapture/> (lib/origen.ts).
      {
        source: "/expo",
        destination: "/diagnostico?cupon=EXPOPYME",
        permanent: false,
      },
    ]
  },
}

// Sentry (observabilidad). Los errores de servidor, edge y navegador se
// reportan a somosbrujula/brujula; la inicialización vive en
// sentry.server.config.ts, sentry.edge.config.ts e instrumentation-client.ts.
// Los source maps sólo se suben cuando hay SENTRY_AUTH_TOKEN (en Vercel);
// sin token el build compila igual y los errores llegan, pero minificados.
export default withSentryConfig(nextConfig, {
  org: "somosbrujula",
  project: "brujula",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  // Quita las llamadas al logger interno del SDK del bundle del navegador.
  disableLogger: true,
})
