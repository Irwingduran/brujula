/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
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
