import { test, expect } from "@playwright/test"
import { createHash, randomBytes } from "crypto"
import { base } from "../support/base"
import { avanzar, datosUnicos, llenarPaso1 } from "./wizard-helpers"

/**
 * El dueño que llega desde el enlace de su diagnóstico por fuera no debería
 * reescribir lo que ya revisamos. Pero la precarga es sólo un valor inicial:
 * si ya dejó respuestas a medias, manda su borrador.
 */

const NEGOCIO = "Taquería La Precarga"
const CIUDAD = "Puebla"
const VENDE = "tacos árabes"

async function sembrarVisitaConEnlace() {
  const token = randomBytes(32).toString("base64url")
  const sufijo = randomBytes(4).toString("hex")
  const visita = await base.visitaExterna.create({
    data: {
      codigo: `qa-${sufijo}`,
      codigo_corto: sufijo.slice(0, 5).toUpperCase(),
      campana: "agente_v0",
      fecha: new Date(),
      negocio: NEGOCIO,
      ciudad: CIUDAD,
      vende: VENDE,
      url: "https://precarga.example.com",
      giro: "restaurante",
      veredicto: "dificil",
      veredicto_titulo: "Fue muy difícil encontrarte.",
      enc: 10,
      web: 50,
      red_pct: 20,
      criterios: {},
      hallazgos: [],
      sintomas: [],
      raw_json: {},
    },
  })
  await base.publicResultAccess.create({
    data: {
      token_hash: createHash("sha256").update(token).digest("hex"),
      visita_externa_id: visita.id,
      canal: "manual",
    },
  })
  return token
}

test("el enlace de la visita precarga el paso 1 con lo que ya sabíamos", async ({ page }) => {
  const token = await sembrarVisitaConEnlace()
  await page.goto(`/diagnostico/visita/${token}`)

  await expect(page.locator("#nombre_negocio")).toHaveValue(NEGOCIO)
  await expect(page.locator("#ciudad")).toHaveValue(CIUDAD)
  await expect(page.locator("#que_vende")).toHaveValue(VENDE)
  // `giro` coincide exacto con un valor de INDUSTRIES, así que sí se precarga.
  await expect(page.locator("select").first()).toHaveValue("restaurante")
  // Lo de adentro no se puede saber desde fuera: sigue en blanco.
  await expect(page.locator("#nombre")).toHaveValue("")
})

test("un token inválido arranca el wizard vacío, sin error", async ({ page }) => {
  await page.goto(`/diagnostico/visita/${"x".repeat(43)}`)
  await expect(page.locator("#nombre_negocio")).toHaveValue("")
  await expect(page.locator("#nombre")).toBeVisible()
})

test("el borrador gana sobre la precarga", async ({ page }) => {
  const token = await sembrarVisitaConEnlace()
  const datos = datosUnicos()

  // El dueño llena el paso 1 con lo suyo y avanza: ahí se guarda el borrador.
  await page.goto(`/diagnostico/visita/${token}`)
  await llenarPaso1(page, datos.nombre)
  await page.locator("#nombre_negocio").fill("Lo que yo escribí")
  await page.locator("#ciudad").fill("Guadalajara")
  await avanzar(page).click()
  await expect(page.locator("#email")).toBeVisible()

  // Vuelve a abrir el mismo enlace: debe retomar su borrador, no la precarga.
  await page.goto(`/diagnostico/visita/${token}`)
  await expect(page.locator("#email")).toBeVisible()
  await page.getByRole("button", { name: /Atrás/ }).first().click()
  await expect(page.locator("#nombre_negocio")).toHaveValue("Lo que yo escribí")
  await expect(page.locator("#ciudad")).toHaveValue("Guadalajara")
})
