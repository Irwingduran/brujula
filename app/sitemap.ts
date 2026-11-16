import type { MetadataRoute } from "next"

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.somosbrujula.com.mx"

// Sólo las páginas públicas y estáticas. /resultado/[token]
// y /admin son privadas o específicas de cada
// visitante (llevan `noindex` en su propia metadata) y no pertenecen aquí.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: siteUrl,
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${siteUrl}/diagnostico`,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/soluciones`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/privacidad`,
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ]
}
