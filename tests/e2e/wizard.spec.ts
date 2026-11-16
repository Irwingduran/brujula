import { expect, test } from "@playwright/test"
import { base } from "../support/base"
import { avanzar, completarWizard, datosUnicos, llenarPaso1 } from "./wizard-helpers"

test("«Atrás» desde el paso 2 conserva lo capturado en el paso 1", async ({ page }) => {
  const { nombre } = datosUnicos()
  await page.goto("/diagnostico")
  await llenarPaso1(page, nombre)
  await avanzar(page).click()
  await expect(page.locator("#email")).toBeVisible()
  await page.getByRole("button", { name: "Atrás" }).last().click()
  await expect(page.locator("#nombre")).toHaveValue(nombre)
  await expect(page.getByRole("button", { name: "2-5 empleados" })).toHaveAttribute("aria-pressed", "true")
})

test("recargar la página retoma el borrador en el paso donde iba", async ({ page }) => {
  await page.goto("/diagnostico")
  await llenarPaso1(page, datosUnicos().nombre)
  await avanzar(page).click()
  await expect(page.locator("#email")).toBeVisible()
  await page.reload()
  await expect(page.locator("#email")).toBeVisible()
})

test("el wizard completo termina en un resultado con sus dos caminos, abrible por su enlace", async ({ page, browser }) => {
  const datos = datosUnicos()
  await completarWizard(page, datos)
  // El tercer camino, el diagnóstico a fondo, se retiró el 7 de noviembre de 2026.
  for (const camino of ["Llamada con un experto", "Recibirlo por correo"]) {
    await expect(page.getByRole("button", { name: new RegExp(camino) })).toBeVisible()
  }
  const lead = await base.lead.findFirstOrThrow({ where: { email: datos.email } })
  expect(lead.diagnostico_v2).not.toBeNull()

  // BUG-024: ni precio mensual ni retorno estimado en lo público.
  await expect(page.getByText(/MXN\/mes/)).toHaveCount(0)
  await expect(page.getByText(/ROI estimado/)).toHaveCount(0)

  // El enlace funciona en otro navegador, sin la sesión ni el borrador de quien lo llenó.
  const otro = await browser.newContext()
  const visita = await otro.newPage()
  await visita.goto(page.url())
  await expect(visita.getByRole("button", { name: /Llamada con un experto/ })).toBeVisible()
  await otro.close()
})

test("pedir una llamada sin agenda guarda el teléfono y muestra el aviso junto al campo", async ({ page }) => {
  const datos = datosUnicos()
  await completarWizard(page, datos)
  await page.getByRole("button", { name: /Llamada con un experto/ }).click()
  const modal = page.getByRole("dialog")
  await expect(modal.getByText("¿Cuándo te llamamos?")).toBeVisible()
  await expect(modal.getByRole("link", { name: /aviso de privacidad/i })).toHaveAttribute("target", "_blank")
  await modal.locator("textarea").fill("Martes por la tarde")
  await modal.locator('input[type="tel"]').fill("5512345678")
  await modal.getByRole("button", { name: "Solicitar llamada" }).click()
  await expect(modal.getByText("¡Listo!")).toBeVisible()
  const lead = await base.lead.findFirstOrThrow({ where: { email: datos.email } })
  expect(lead.telefono).toBe("5512345678")
  expect(lead.llamada_solicitada_at).not.toBeNull()
  expect(lead.llamada_confirmada_at).toBeNull()
  expect(lead.llamada_agendada_at).toBeNull()
})
