/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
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

export default nextConfig
