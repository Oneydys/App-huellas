import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Revisión automática con axe-core (WCAG 2.x A y AA): sin fallos serios ni críticos.
// La app no tiene tema oscuro propio (la identidad visual fija el modo claro): en "dark" se comprueba
// que la pantalla sigue siendo legible y sin fallos cuando el sistema pide oscuro.
const AXE = readFileSync(path.resolve("node_modules/axe-core/axe.min.js"), "utf8");
const PUBLICAS = ["/", "/onboarding", "/legal/privacidad", "/legal/terminos", "/legal/cookies", "/encontrada/HU-000000"];
const APP = ["/app", "/app/calendario", "/app/carnet", "/app/carnet/perdida", "/app/perfil", "/app/resumen", "/app/urgencia", "/app/registrar"];

async function axeSinFallos(page: Page) {
  // Espera a que terminen las animaciones de entrada: axe mide contraste sobre opacidades a medio camino.
  // El tope evita quedarse esperando animaciones infinitas (p. ej. esqueletos de carga).
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
      new Promise((resolver) => setTimeout(resolver, 1500)),
    ]),
  );
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    type Violacion = { id: string; impact?: string | null; nodes: unknown[] };
    const axe = (window as unknown as { axe: { run: (c: Document, o: object) => Promise<{ violations: Violacion[] }> } }).axe;
    const r = await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] });
    return r.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => ({ id: v.id, impacto: v.impact, nodos: v.nodes.length }));
  });
}

/** Demostración: la portada abre el carnet de Milo (ruta /demostracion, sin registro ni pago). */
async function entrarConDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Entra al carnet de Milo" }).first().click();
  await expect(page).toHaveURL(/\/demostracion$/);
}

/** Plan gratis, recorrido actual: portada → planes → onboarding (crea el carnet) → acceso → /app. */
async function entrarAppGratis(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Crear el carnet de mi mascota" }).first().click();
  await expect(page).toHaveURL(/\/paywall$/);
  await page.getByRole("button", { name: "Continuar con el plan gratis" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByRole("button", { name: /Gato mestizo/ }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page.getByLabel("Nombre de tu mascota").fill("Michi");
  await page.getByRole("button", { name: "Continuar con Michi" }).click();
  await expect(page.getByRole("heading", { name: "Michi ya tiene carnet" })).toBeVisible();
  await page.getByRole("button", { name: "Completar su calendario" }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page.getByLabel("País").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page.getByRole("button", { name: "Ver su próximo cuidado" }).click();
  await expect(page.getByRole("heading", { name: "¿Tienes dudas?" })).toBeVisible();
  await page.getByRole("button", { name: "Guardar y continuar" }).click();
  await expect(page).toHaveURL(/\/acceso$/);

  await page.getByLabel("Tu correo").fill("prueba@ejemplo.com");
  await page.getByRole("button", { name: "Entrar a la app" }).click();
  await expect(page).toHaveURL(/\/app$/);
}

// Rutas que también existen en la demostración (/demostracion). El resto solo existe con una mascota propia.
const EN_DEMO: Record<string, string> = {
  "/app": "/demostracion",
  "/app/calendario": "/demostracion/calendario",
  "/app/carnet": "/demostracion/carnet",
  "/app/resumen": "/demostracion/resumen",
  "/app/urgencia": "/demostracion/urgencia",
};

for (const esquema of ["light", "dark"] as const) {
  test.describe(`modo ${esquema === "light" ? "claro" : "oscuro del sistema"}`, () => {
    test.use({ colorScheme: esquema });

    for (const ruta of PUBLICAS) {
      test(`axe sin fallos serios ni críticos en ${ruta}`, async ({ page }) => {
        await page.goto(ruta);
        expect(await axeSinFallos(page)).toEqual([]);
      });
    }

    for (const ruta of APP) {
      test(`axe sin fallos serios ni críticos en ${ruta}`, async ({ page }) => {
        if (EN_DEMO[ruta]) {
          await entrarConDemo(page);
          await page.goto(EN_DEMO[ruta]);
        } else {
          test.setTimeout(120_000);
          await entrarAppGratis(page);
          await page.goto(ruta);
        }
        await expect(page.locator("main").first()).toBeVisible();
        expect(await axeSinFallos(page)).toEqual([]);
      });
    }
  });
}
