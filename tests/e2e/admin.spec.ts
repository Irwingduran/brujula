import { expect, test, type Page } from "@playwright/test"
import { ADMIN_PRUEBA } from "../support/entorno.mjs"
import { envioValido } from "../support/datos"

async function entrarComoAdmin(page: Page) {
  await page.goto("/admin/login")
  await page.locator("#email").fill(ADMIN_PRUEBA.email)
  await page.locator("#password").fill(ADMIN_PRUEBA.password)
  await page.getByRole("button", { name: /iniciar|entrar/i }).click()
  await expect(page).toHaveURL(/\/admin\/?$/)
}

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

test("BUG-023: el WhatsApp del admin avisa si pidió contacto y abre un mensaje sin datos internos", async ({ page, context }) => {
  // Un lead que pidió llamada y dejó su teléfono, creado por las mismas APIs que usa el wizard.
  const email = `admin-wa-${Date.now()}@example.com`
  const creado = await page.request.post("/api/leads", { data: envioValido(email) })
  expect(creado.status()).toBe(201)
  const { id } = await creado.json()
  const llamada = await page.request.post(`/api/leads/${id}/solicitar-llamada`, {
    data: { preferencia_horaria: "Martes", telefono: "+52 55 1234 5678" },
  })
  expect(llamada.ok()).toBeTruthy()

  // wa.me no se visita de verdad: se intercepta y se revisa la URL.
  await context.route("https://wa.me/**", (ruta) => ruta.fulfill({ status: 200, body: "wa.me (prueba)" }))
  await entrarComoAdmin(page)
  await page.goto(`/admin/leads/${id}`)
  await expect(page.getByText("Pidió una llamada")).toBeVisible()
  const [ventana] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("button", { name: "Escribirle por WhatsApp" }).click(),
  ])
  await ventana.waitForURL(/^https:\/\/wa\.me\//)
  const url = new URL(ventana.url())
  expect(url.pathname).toBe("/525512345678")
  const texto = url.searchParams.get("text") ?? ""
  expect(texto).toContain("/resultado/")
  expect(texto).not.toMatch(/score|\/100|potencial/i)
})
