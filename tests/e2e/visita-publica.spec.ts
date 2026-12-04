import { test, expect } from "@playwright/test"
import { createHash, randomBytes } from "crypto"
import { base } from "../support/base"

/**
 * La página que ve el negocio. Se siembra el documento ya publicado tal como
 * lo escribe `construirPublicacion`, para comprobar que el renderizador lo
 * sirve sin recalcular nada.
 *
 * El JSON va escrito a mano a propósito: así esta prueba también documenta el
 * contrato de la versión 1, y falla si alguien le cambia la forma sin subir la
 * versión.
 */

// PNG de 1×1 como data URI: la prueba no depende de la red ni de Blob.
const IMG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg=="

const DOC = {
  version: 1,
  publicado_at: "2026-11-19T00:05:00.000Z",
  negocio: {
    nombre: "Adbee de prueba",
    ciudad: "Puebla",
    giro: "agencia",
    vende: "marketing digital",
    url: "https://adbee.example.com",
    red: null,
    competidor: null,
  },
  veredicto: { clave: "dificil", titulo: "Fue muy difícil encontrarte." },
  ejes: { enc: 0, web: 100, red: 100 },
  mensaje: "No probado",
  hallazgos: ["Buscando tu nombre en Google no apareces en la primera página."],
  sintomas: ["invisible_google"],
  criterios: [
    {
      id: "g_nombre",
      titulo: "Buscar «nombre + ciudad» en Google",
      eje: "enc",
      linea: "Buscando tu nombre en Google no apareces en la primera página.",
      tono: "bad",
      // La nota es interna y no debe salir en la página pública.
      evidencia: { url: "https://google.com/search?q=adbee", nota: "apunte interno de Kioto", captura: IMG },
    },
  ],
  capturas: [
    { criterio: "g_nombre", titulo: "Buscar «nombre + ciudad» en Google", url: IMG, nombre: "g_nombre.png" },
    { criterio: null, titulo: null, url: IMG, nombre: "anuncios.png" },
  ],
}

async function sembrarPublicada() {
  const token = randomBytes(32).toString("base64url")
  const sufijo = randomBytes(4).toString("hex")
  const visita = await base.visitaExterna.create({
    data: {
      codigo: `qa-pub-${sufijo}`,
      codigo_corto: sufijo.slice(0, 5).toUpperCase(),
      campana: "agente_v0",
      fecha: new Date(),
      negocio: DOC.negocio.nombre,
      ciudad: DOC.negocio.ciudad,
      vende: DOC.negocio.vende,
      giro: DOC.negocio.giro,
      veredicto: DOC.veredicto.clave,
      veredicto_titulo: DOC.veredicto.titulo,
      enc: DOC.ejes.enc,
      web: DOC.ejes.web,
      red_pct: DOC.ejes.red,
      criterios: { g_nombre: 0 },
      hallazgos: DOC.hallazgos,
      sintomas: DOC.sintomas,
      raw_json: {},
      publicado_at: new Date(DOC.publicado_at),
      publicado_version: 1,
      publicado_json: DOC,
    },
  })
  const acceso = await base.publicResultAccess.create({
    data: {
      token_hash: createHash("sha256").update(token).digest("hex"),
      visita_externa_id: visita.id,
      canal: "correo",
      destinatario: "dueno@example.com",
      enviado_at: new Date(),
    },
  })
  return { token, accesoId: acceso.id, codigoCorto: visita.codigo_corto }
}

test("el negocio ve su diagnóstico completo en el enlace", async ({ page }) => {
  const { token } = await sembrarPublicada()
  await page.goto(`/visita/${token}`)

  await expect(page.getByRole("heading", { name: DOC.negocio.nombre })).toBeVisible()
  await expect(page.getByRole("heading", { name: DOC.veredicto.titulo })).toBeVisible()
  await expect(page.getByText(DOC.hallazgos[0]).first()).toBeVisible()
  await expect(page.getByText(DOC.criterios[0].titulo).first()).toBeVisible()
  // Los tres ejes, con su porcentaje. Exacto: "0%" también casa dentro de
  // "100%". Y `.first()` porque cada eje se nombra dos veces: en el marcador
  // de arriba y como título de su sección de criterios.
  await expect(page.getByText("¿Te encuentran?").first()).toBeVisible()
  await expect(page.getByText("¿Te entienden?").first()).toBeVisible()
  await expect(page.getByText("¿Estás vivo?").first()).toBeVisible()
  await expect(page.getByText("0%", { exact: true })).toBeVisible()
  await expect(page.getByText("100%", { exact: true })).toHaveCount(2)
})

test("los apuntes internos del agente no salen en la página", async ({ page }) => {
  const { token } = await sembrarPublicada()
  await page.goto(`/visita/${token}`)
  await expect(page.getByText("apunte interno de Kioto")).toHaveCount(0)
})

test("las capturas abren en el visor, sin salir de la página", async ({ page }) => {
  const { token } = await sembrarPublicada()
  await page.goto(`/visita/${token}`)
  const url = page.url()

  await page.getByRole("button", { name: /Buscar «nombre \+ ciudad» en Google/ }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await expect(page.getByText("1 de 2")).toBeVisible()
  expect(page.url()).toBe(url)

  await page.getByRole("button", { name: "Captura siguiente" }).click()
  await expect(page.getByText("2 de 2")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

test("el CTA lleva al wizard con el token y la atribución", async ({ page }) => {
  const { token, codigoCorto } = await sembrarPublicada()
  await page.goto(`/visita/${token}`)
  const cta = page.getByRole("link", { name: /Empezar mi diagnóstico/ })
  await expect(cta).toHaveAttribute("href", `/diagnostico/visita/${token}?v=${codigoCorto}`)
})

test("abrir el enlace cuenta una apertura y recargar no la duplica", async ({ page }) => {
  const { token, accesoId } = await sembrarPublicada()

  await page.goto(`/visita/${token}`)
  await expect(page.getByRole("heading", { name: DOC.veredicto.titulo })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("heading", { name: DOC.veredicto.titulo })).toBeVisible()

  // El registro es best-effort y no bloquea la respuesta; se le da margen.
  await expect
    .poll(async () => (await base.publicResultAccess.findUnique({ where: { id: accesoId } }))?.aperturas, {
      timeout: 10_000,
    })
    .toBe(1)
  const acceso = await base.publicResultAccess.findUnique({ where: { id: accesoId } })
  expect(acceso?.primera_apertura_at).not.toBeNull()
})

test("un token revocado deja de abrir", async ({ page }) => {
  const { token, accesoId } = await sembrarPublicada()
  await base.publicResultAccess.update({ where: { id: accesoId }, data: { revoked_at: new Date() } })
  const res = await page.goto(`/visita/${token}`)
  expect(res?.status()).toBe(404)
})
