import { describe, expect, it } from "vitest"
import { renderPropuestaHtml } from "@/lib/email"
import { enlaceWhatsApp, mensajeWhatsApp, normalizarTelefonoMx } from "@/lib/whatsapp-enlace"
import { PUERTO_API } from "../support/vitest-servidor"

// BUG-022 y BUG-023: nada interno (precio de IA, score, etiqueta comercial) llega al lead.

describe("BUG-022: correo «Recibirlo por correo»", () => {
  const html = renderPropuestaHtml(
    {
      nombre: "<b>Ana</b> López",
      email: "ana@example.com",
      id: "lead",
      publicResultToken: "tok",
      industria: "retail",
      tamano_empresa: "2_5",
      diagnostico_texto: "Resumen <script>alert(1)</script>",
      plan_accion: [{ paso: "Paso <i>1</i>", descripcion: "Haz esto", urgencia: "inmediata" }],
      beneficios: ["Menos <u>caos</u>"],
    },
    "https://www.somosbrujula.com.mx/resultado/tok",
  )

  it("no muestra servicio recomendado ni precio", () => {
    expect(html).not.toMatch(/Servicio recomendado|Inversión|rango_precio/)
  })

  it("se presenta como diagnóstico completo, no como propuesta", () => {
    expect(html).toContain("Aquí está tu diagnóstico completo.")
    expect(html).not.toContain("tu propuesta completa")
  })

  it("escapa los textos, empezando por el nombre", () => {
    expect(html).not.toMatch(/<script>|<b>Ana|<i>1|<u>caos/)
    expect(html).toContain("&lt;b&gt;Ana&lt;/b&gt;")
  })
})

describe("BUG-023: WhatsApp desde el admin", () => {
  it("normaliza los teléfonos como los escribe la gente", () => {
    expect(normalizarTelefonoMx("+52 55 1234 5678")).toBe("525512345678")
    expect(normalizarTelefonoMx("55-1234-5678")).toBe("525512345678")
    expect(normalizarTelefonoMx("521 55 1234 5678")).toBe("525512345678")
    expect(normalizarTelefonoMx("1234")).toBeNull()
  })

  it("el mensaje no trae score ni etiqueta comercial", () => {
    const mensaje = mensajeWhatsApp("Ana López", "https://x/resultado/tok")
    expect(mensaje).toContain("Hola Ana,")
    expect(mensaje).toContain("https://x/resultado/tok")
    expect(mensaje).not.toMatch(/score|\/100|potencial|Buenas señales|En análisis|conversamos/i)
  })

  it("arma un enlace wa.me con el mensaje", () => {
    const url = enlaceWhatsApp("5512345678", "Ana", "https://x/r")
    expect(url).toMatch(/^https:\/\/wa\.me\/525512345678\?text=/)
  })

  it("la ruta del enlace es sólo para el admin", async () => {
    const r = await fetch(`http://127.0.0.1:${PUERTO_API}/api/leads/cualquiera/whatsapp-enlace`, { method: "POST" })
    expect(r.status).toBe(401)
  })
})
