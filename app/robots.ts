import type { MetadataRoute } from "next"

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.somosbrujula.com.mx"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // /resultado/[token] no se bloquea aquí: ya declara `noindex` en su
      // propia metadata (ver app/resultado/[id]/page.tsx) — bloquear el
      // rastreo impediría que el rastreador vea esa directiva y la URL
      // podría listarse igual, sin contenido.
      disallow: ["/admin", "/api"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
