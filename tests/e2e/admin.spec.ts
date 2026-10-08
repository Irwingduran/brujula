import { expect, test } from "@playwright/test"
import { ADMIN_PRUEBA } from "../support/entorno.mjs"

test("sin sesión, el admin manda al login", async ({ page }) => {
  await page.goto("/admin")
  await expect(page).toHaveURL(/\/admin\/login/)
})

test("el admin de prueba entra y la API de leads le responde", async ({ page }) => {
  await page.goto("/admin/login")
  await page.locator("#email").fill(ADMIN_PRUEBA.email)
  await page.locator("#password").fill(ADMIN_PRUEBA.password)
  await page.getByRole("button", { name: /iniciar|entrar/i }).click()
  await expect(page).toHaveURL(/\/admin\/?$/)
  const respuesta = await page.request.get("/api/leads")
  expect(respuesta.status()).toBe(200)
})

test("una contraseña equivocada no entra", async ({ page }) => {
  await page.goto("/admin/login")
  await page.locator("#email").fill(ADMIN_PRUEBA.email)
  await page.locator("#password").fill("no-es-la-contraseña")
  await page.getByRole("button", { name: /iniciar|entrar/i }).click()
  await expect(page.getByText("Credenciales incorrectas")).toBeVisible()
})
