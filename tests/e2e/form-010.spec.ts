import { expect, test } from "@playwright/test"
import { PRIVACIDAD_VERSION, TEXTOS_PRIVACIDAD } from "../../lib/privacidad"
import { base } from "../support/base"
import { avanzar, completarWizard, datosUnicos, llenarPaso1 } from "./wizard-helpers"

// FORM-010 — aviso enlazado, promesa coherente y constancia de la casilla.

test("el enlace al aviso se ve antes de escribir el nombre y abre en otra pestaña", async ({ page }) => {
  await page.goto("/diagnostico")
  await expect(page.locator("#nombre")).toHaveValue("")
  const enlace = page.getByRole("link", { name: /aviso de privacidad/i })
  await expect(enlace).toBeVisible()
  await expect(enlace).toHaveAttribute("href", "/privacidad")
  await expect(enlace).toHaveAttribute("target", "_blank")
})

test("la sesión se crea al salir del nombre con la versión de los textos", async ({ page }) => {
  const antes = new Date()
  await page.goto("/diagnostico")
  const creada = page.waitForResponse((r) => r.url().endsWith("/api/wizard-session") && r.request().method() === "POST")
  await page.locator("#nombre").fill(datosUnicos().nombre)
  await page.locator("#nombre").blur()
  expect((await creada).status()).toBe(201)
  const sesion = await base.wizardSession.findFirst({ where: { created_at: { gte: antes } }, orderBy: { created_at: "desc" } })
  expect(sesion?.aviso_version).toBe(PRIVACIDAD_VERSION)
})

test("el paso 2 promete lo mismo que la landing y la casilla arranca sin marcar", async ({ page }) => {
  await page.goto("/diagnostico")
  await llenarPaso1(page, datosUnicos().nombre)
  await avanzar(page).click()
  await expect(page.getByText(TEXTOS_PRIVACIDAD.promesa)).toBeVisible()
  await expect(page.getByText(/solo se usarán para enviarte tu diagnóstico/i)).toHaveCount(0)
  await expect(page.locator("#pide_seguimiento")).not.toBeChecked()
  await expect(page.getByText(TEXTOS_PRIVACIDAD.casilla)).toBeVisible()
})

for (const pideSeguimiento of [true, false]) {
  test(`el lead guarda la versión y la casilla ${pideSeguimiento ? "marcada" : "sin marcar"}`, async ({ page }) => {
    const datos = datosUnicos()
    await completarWizard(page, datos, pideSeguimiento)
    const lead = await base.lead.findFirstOrThrow({ where: { email: datos.email } })
    expect(lead.aviso_version).toBe(PRIVACIDAD_VERSION)
    if (pideSeguimiento) expect(lead.consentimiento_seguimiento_at).not.toBeNull()
    else expect(lead.consentimiento_seguimiento_at).toBeNull()
    const sesion = await base.wizardSession.findFirstOrThrow({ where: { lead_id: lead.id } })
    expect(sesion.aviso_version).toBe(PRIVACIDAD_VERSION)
  })
}
