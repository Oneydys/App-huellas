import { expect, test, type Page } from "@playwright/test";

// Flujo «Hecho hoy» en Otros cuidados: el cuidado se completa y queda en Mis registros con su título y su nota,
// sin crear una observación genérica.

async function crearCarnetYEntrar(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Crear el carnet de mi mascota" }).first().click();
  await page.getByRole("button", { name: "Continuar con el plan gratis" }).click();
  await page.getByRole("button", { name: /Milo/ }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page.getByLabel("Nombre de tu mascota").fill("Michi");
  await page.getByRole("button", { name: "Continuar con Michi" }).click();
  await page.getByRole("button", { name: "Completar su calendario" }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click(); // edad
  await page.getByLabel("País").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Continuar", exact: true }).click(); // raza y país
  await page.getByRole("button", { name: "Ver su próximo cuidado" }).click(); // peso y prioridad
  await expect(page.getByRole("heading", { name: "¿Tienes dudas?" })).toBeVisible();
  await page.getByRole("button", { name: "Guardar y continuar" }).click();
  await expect(page).toHaveURL(/\/acceso$/);
  await page.getByLabel("Tu correo").fill("prueba@ejemplo.com");
  await page.getByRole("button", { name: "Entrar a la app" }).click();
  await expect(page).toHaveURL(/\/app$/);
}

test("Hecho hoy en un cuidado de Otros cuidados lo registra con su título y su nota, sin observación", async ({ page }) => {
  await crearCarnetYEntrar(page);
  await page.goto("/app/calendario");

  await page.getByRole("button", { name: "Programar", exact: true }).first().click();
  await page.getByLabel("¿Qué cuidado es?").selectOption("otro");
  await page.getByLabel("Nombre del cuidado").fill("Baño de Boby");
  await page.getByLabel("Nota (opcional)").fill("Con shampoo suave");
  await page.getByRole("button", { name: "Programar cuidado" }).click();

  const programado = page.getByText("Baño de Boby").first();
  await expect(programado).toBeVisible();
  await page
    .locator("li, article, div")
    .filter({ hasText: "Baño de Boby" })
    .getByRole("button", { name: "Hecho hoy" })
    .first()
    .click();

  await expect(page.getByText("Listo: registramos «Otros cuidados» de hoy.")).toBeVisible();

  const misRegistros = page.locator("section, div").filter({ has: page.getByRole("heading", { name: "Mis registros" }) }).last();
  await expect(misRegistros.getByText("OTROS CUIDADOS", { exact: false })).toBeVisible();
  await expect(misRegistros.getByText("Baño de Boby")).toBeVisible();
  await expect(misRegistros.getByText("Con shampoo suave")).toBeVisible();
  await expect(misRegistros.getByText("Observación", { exact: true })).toHaveCount(0);
});
