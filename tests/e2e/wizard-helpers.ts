import { expect, type Page } from "@playwright/test"

export function datosUnicos() {
  const id = Math.random().toString(36).slice(2, 8)
  return { nombre: `QA E2E ${id}`, email: `e2e-${id}@example.com` }
}

// El botón de avanzar existe arriba y al final del paso; se usa el de abajo,
// que es el que tiene a la vista quien llena el formulario.
const avanzar = (page: Page) =>
  page.getByRole("button", { name: /^(Continuar|Ver mi diagnóstico)$/ }).last()

export async function llenarPaso1(page: Page, nombre: string) {
  await page.locator("#nombre").fill(nombre)
  await page.locator("#nombre").blur()
  // Nombre del negocio y ciudad son obligatorios. El servidor de pruebas no
  // tiene AGENTE_WEBHOOK_URL, así que no se encarga ninguna visita por fuera.
  await page.locator("#nombre_negocio").fill(`Negocio de ${nombre}`)
  await page.locator("#ciudad").fill("Monterrey")
  await page.locator("select").first().selectOption("servicios_profesionales")
  await page.getByRole("button", { name: "2-5 empleados" }).click()
  await page.getByRole("checkbox").first().click()
  await page.getByRole("button", { name: "WhatsApp", exact: true }).click()
}

export async function llenarPaso2(page: Page, email: string, pideSeguimiento: boolean) {
  await expect(page.locator("#email")).toBeVisible()
  await page.locator("#email").fill(email)
  if (pideSeguimiento) await page.locator("#pide_seguimiento").check()
}

// Paso 3 sin llave de OpenAI: preguntas de respaldo en una o dos rondas y al
// final presupuesto y urgencia.
export async function llenarPaso3(page: Page) {
  for (let ronda = 0; ronda < 4; ronda++) {
    const cierre = page.getByText("¿Cuál es tu presupuesto mensual estimado?")
    await expect(page.locator("fieldset legend").first().or(cierre)).toBeVisible({ timeout: 30_000 })
    if (await cierre.isVisible()) {
      await page.getByRole("button", { name: "Aún no lo he definido" }).click()
      await page.getByRole("button", { name: "Solo estoy explorando" }).click()
      await avanzar(page).click()
      return
    }
    for (const pregunta of await page.locator("fieldset").all()) {
      await pregunta.getByRole("button").or(pregunta.getByRole("checkbox")).first().click()
    }
    await avanzar(page).click()
  }
  throw new Error("El paso 3 no llegó al cierre de presupuesto y urgencia")
}

// Recorre el wizard completo y espera a que redirija al resultado.
export async function completarWizard(page: Page, datos: { nombre: string; email: string }, pideSeguimiento = false) {
  await page.goto("/diagnostico")
  await llenarPaso1(page, datos.nombre)
  await avanzar(page).click()
  await llenarPaso2(page, datos.email, pideSeguimiento)
  await avanzar(page).click()
  await llenarPaso3(page)
  await page.waitForURL(/\/resultado\/[^/]+$/, { timeout: 90_000 })
}

export { avanzar }
