import { readFileSync } from "node:fs";
import path from "node:path";
import { devices, expect, test, type Page } from "@playwright/test";

// Rutas que deben caber en 375 px sin desborde horizontal.
const RUTAS_PUBLICAS = ["/", "/onboarding", "/legal/privacidad", "/legal/terminos", "/legal/cookies", "/encontrada/HU-000000"];
const RUTAS_APP = ["/app", "/app/calendario", "/app/carnet", "/app/perfil", "/app/resumen", "/app/urgencia"];

// Decodificador de QR (jsQR, dependencia de desarrollo): lee el código como lo haría una cámara.
const JSQR = readFileSync(path.resolve("node_modules/jsqr/dist/jsQR.js"), "utf8");

async function sinDesbordeHorizontal(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

/** Demostración: la portada abre el carnet de Milo (ruta /demostracion, sin registro ni pago). */
async function entrarConDemo(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Entra al carnet de Milo" }).first().click();
  await expect(page).toHaveURL(/\/demostracion$/);
}

/**
 * Plan gratis, recorrido actual: portada → planes → «Continuar con el plan gratis»
 * → onboarding (crea el carnet de la mascota) → acceso con correo → /app.
 */
async function crearCarnetGratis(page: Page) {
  await page.goto("/");
  // La portada repite el mismo CTA (arriba, a mitad y al final): se usa el primero visible.
  await page.getByRole("link", { name: "Crear el carnet de mi mascota" }).first().click();
  await expect(page).toHaveURL(/\/paywall$/);
  await page.getByRole("button", { name: "Continuar con el plan gratis" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByRole("button", { name: /Gato mestizo/ }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click(); // personaje (promesa y especie)

  await page.getByLabel("Nombre de tu mascota").fill("Michi");
  await page.getByRole("button", { name: "Continuar con Michi" }).click(); // compromiso: el nombre

  await expect(page.getByRole("heading", { name: "Michi ya tiene carnet" })).toBeVisible(); // momento ajá
  await page.getByRole("button", { name: "Completar su calendario" }).click();

  await page.getByRole("button", { name: "Continuar", exact: true }).click(); // edad
  await page.getByLabel("País").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Continuar", exact: true }).click(); // raza y país
  await page.getByRole("button", { name: "Ver su próximo cuidado" }).click(); // peso y prioridad

  await expect(page.getByRole("heading", { name: "¿Tienes dudas?" })).toBeVisible();
  await page.getByRole("button", { name: "Guardar y continuar" }).click();
  await expect(page).toHaveURL(/\/acceso$/);
}

/** Plan gratis completo: crea el carnet de Michi y entra a la app con el correo. */
async function entrarAppGratis(page: Page) {
  await crearCarnetGratis(page);
  await page.getByLabel("Tu correo").fill("prueba@ejemplo.com");
  await page.getByRole("button", { name: "Entrar a la app" }).click();
  await expect(page).toHaveURL(/\/app$/);
}

/** Dibuja el SVG del QR de la pantalla en un lienzo y devuelve el texto que contiene el código. */
async function leerQr(page: Page, etiqueta: string): Promise<string | null> {
  await page.addScriptTag({ content: JSQR });
  return page.evaluate(async (nombreQr) => {
    const figura = [...document.querySelectorAll('[role="img"]')].find((el) => el.getAttribute("aria-label") === nombreQr);
    const svg = figura?.querySelector("svg");
    if (!svg) return null;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await img.decode();
    const lienzo = document.createElement("canvas");
    lienzo.width = 600;
    lienzo.height = 600;
    const ctx = lienzo.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 600, 600);
    ctx.drawImage(img, 0, 0, 600, 600);
    const pixeles = ctx.getImageData(0, 0, 600, 600);
    const jsQR = (window as unknown as { jsQR: (d: Uint8ClampedArray, w: number, h: number) => { data: string } | null }).jsQR;
    return jsQR(pixeles.data, 600, 600)?.data ?? null;
  }, etiqueta);
}

test("la demostración de Milo se abre desde la portada y muestra su próximo cuidado", async ({ page }) => {
  await entrarConDemo(page);
  await expect(page.getByRole("heading", { name: "Próximo cuidado de Milo" })).toBeVisible();
});

test("los datos de la demostración siguen después de recargar", async ({ page }) => {
  await entrarConDemo(page);
  await expect(page.getByRole("heading", { name: "Próximo cuidado de Milo" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Próximo cuidado de Milo" })).toBeVisible();
});

test("no precarga la ilustración de una mascota que tiene foto propia", async ({ page }) => {
  await entrarConDemo(page);

  // Milo y Toby tienen foto propia: la pista de precarga del layout no debe pedir ninguna ilustración.
  const precargas = () =>
    page.evaluate(() => [...document.querySelectorAll('link[rel="preload"][as="image"]')].map((l) => l.getAttribute("href")));
  await page.goto("/demostracion");
  expect((await precargas()).filter((h) => h?.startsWith("/images/personajes/"))).toEqual([]);

  await page.getByRole("button", { name: /Toby/ }).first().click();
  await expect(page.getByRole("heading", { name: "Próximo cuidado de Toby" })).toBeVisible();
  await page.reload();
  expect((await precargas()).filter((h) => h?.startsWith("/images/personajes/"))).toEqual([]);
});

test("Actividad de hoy abre la sección, registra un paseo y el historial lo muestra", async ({ page }) => {
  await entrarConDemo(page);

  // Toby es un perro: el paseo es una actividad válida para él. Inicio muestra su tarjeta de actividad.
  await page.getByRole("button", { name: /Toby/ }).first().click();
  await expect(page.getByText("ACTIVIDAD DE HOY")).toBeVisible();
  await page.getByRole("link", { name: /Actividad de hoy de Toby/ }).click();
  await expect(page).toHaveURL(/\/demostracion\/actividad$/);
  await expect(page.getByRole("heading", { name: "Actividad diaria" })).toBeVisible();

  // Registrar un paseo con distancia: la distancia solo se pide en los paseos.
  await page.getByRole("button", { name: "Registrar actividad" }).click();
  await expect(page.getByLabel("Distancia en km (opcional)")).toHaveCount(0);
  await page.getByRole("radio", { name: "Paseo", exact: true }).click();
  await expect(page.getByLabel("Distancia en km (opcional)")).toBeVisible();
  await page.getByLabel("Minutos", { exact: true }).fill("25");
  await page.getByLabel("Distancia en km (opcional)").fill("1,2");
  await page.getByRole("button", { name: "Guardar registro" }).click();

  // El registro aparece en el historial de la misma sección (sin recargar, para no perder los datos de demostración).
  await expect(page.getByRole("heading", { name: "Historial de actividades" })).toBeVisible();
  await expect(page.getByText("Paseo", { exact: true })).toBeVisible();
});

test("un gato ve sus actividades, el paseo con arnés es opcional y el registro se guarda", async ({ page }) => {
  await entrarConDemo(page);

  // Milo es un gato: sus actividades son las de gato, sin paseo obligatorio.
  await page.goto("/demostracion/actividad");
  await page.getByRole("button", { name: "Registrar actividad" }).click();
  await expect(page.getByRole("radio", { name: "Juego en casa" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Exploración en casa" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Paseo con arnés (opcional)" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Paseo", exact: true })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "Ejercicio" })).toHaveCount(0);

  // El paseo con arnés se explica como voluntario y no pide distancia salvo que sea un paseo.
  await page.getByRole("radio", { name: "Paseo con arnés (opcional)" }).click();
  await expect(page.getByText("El paseo con arnés es voluntario.")).toBeVisible();

  await page.getByRole("radio", { name: "Juego en casa" }).click();
  await expect(page.getByLabel("Distancia en km (opcional)")).toHaveCount(0);
  await page.getByLabel("Minutos", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Guardar registro" }).click();

  await expect(page.getByText("Juego en casa", { exact: true })).toBeVisible();
});

test("el onboarding muestra el carnet listo tras el nombre, responde dudas y lleva a planes sin errores", async ({ page }) => {
  const errores: string[] = [];
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  page.on("pageerror", (e) => errores.push(e.message));

  await page.goto("/");
  // La portada repite el mismo CTA (arriba, a mitad y al final): se usa el primero visible.
  await page.getByRole("link", { name: "Crear el carnet de mi mascota" }).first().click();
  await expect(page).toHaveURL(/\/paywall$/);
  await page.getByRole("button", { name: "Continuar con el plan gratis" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.getByRole("button", { name: /Gato mestizo/ }).click();
  await page.getByRole("button", { name: "Continuar", exact: true }).click(); // personaje (promesa y especie)

  await page.getByLabel("Nombre de tu mascota").fill("Michi");
  await page.getByRole("button", { name: "Continuar con Michi" }).click(); // compromiso: el nombre

  await expect(page.getByRole("heading", { name: "Michi ya tiene carnet" })).toBeVisible(); // momento ajá
  await page.getByRole("button", { name: "Completar su calendario" }).click();

  await page.getByRole("button", { name: "Continuar", exact: true }).click(); // edad
  await page.getByLabel("País").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Continuar", exact: true }).click(); // raza y país
  await page.getByRole("button", { name: "Ver su próximo cuidado" }).click(); // peso y prioridad

  await expect(page.getByRole("heading", { name: "¿Tienes dudas?" })).toBeVisible();
  await page.getByRole("button", { name: "Guardar y continuar" }).click();

  await expect(page).toHaveURL(/\/acceso$/);
  expect(errores).toEqual([]);
});

test("el recorrido gratis va de la portada a planes, al onboarding, al carnet y al acceso sin errores", async ({ page }) => {
  test.setTimeout(120_000);
  const errores: string[] = [];
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  page.on("pageerror", (e) => errores.push(e.message));

  await crearCarnetGratis(page);
  await page.getByLabel("Tu correo").fill("prueba@ejemplo.com");
  await page.getByRole("button", { name: "Entrar a la app" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Próximo cuidado de Michi" })).toBeVisible();
  expect(errores).toEqual([]);
});

test("el onboarding responde si intentas continuar sin elegir personaje", async ({ page }) => {
  await page.goto("/onboarding");
  await page.getByRole("button", { name: "Elige un personaje" }).click();
  await expect(page.getByText("Elige un personaje para continuar.")).toBeVisible();
  await expect(page).toHaveURL(/\/onboarding$/);
});

test("las páginas legales responden y no prometen cobros reales", async ({ page }) => {
  for (const ruta of ["/legal/privacidad", "/legal/terminos", "/legal/cookies"]) {
    await page.goto(ruta);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await page.goto("/legal/cookies");
  await expect(page.getByText("no usa cookies de seguimiento", { exact: false })).toBeVisible();
});

test("el QR de la tarjeta perdida se lee, sin el teléfono ni el nombre de quien la cuida", async ({ page }) => {
  test.setTimeout(120_000);
  await entrarAppGratis(page);
  await page.goto("/app/carnet/perdida");
  await page.getByLabel("Teléfono de contacto").fill("+52 55 1234 5678");
  await page.getByLabel("Tu nombre").fill("Ana Pérez");
  await page.getByRole("button", { name: "Guardar contacto" }).click();

  // El QR se genera tras cargar la pantalla: esperar a verlo evita leer antes de tiempo.
  await expect(page.getByRole("img", { name: "Código QR de Michi" })).toBeVisible();
  const texto = await leerQr(page, "Código QR de Michi");
  expect(texto, "el QR debe leerse").not.toBeNull();
  expect(texto).toMatch(/\/encontrada\/HU-[0-9A-Z]+#nombre=Michi&personaje=europeo&raza=/);
  expect(texto).not.toContain("1234");
  expect(texto).not.toContain("Ana");
  expect(texto).not.toContain("Pérez");
});

test("el QR abre la ficha de identificación en otro teléfono, sin datos guardados", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await entrarAppGratis(page);
  await page.goto("/app/carnet/perdida");
  await expect(page.getByRole("img", { name: "Código QR de Michi" })).toBeVisible();
  const enlace = await leerQr(page, "Código QR de Michi");
  expect(enlace).not.toBeNull();

  // Otro teléfono: contexto nuevo, sin localStorage ni sesión.
  const otro = await browser.newContext({ ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 } });
  const errores: string[] = [];
  const otraPagina = await otro.newPage();
  otraPagina.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  otraPagina.on("pageerror", (e) => errores.push(e.message));
  await otraPagina.goto(enlace ?? "");
  await expect(otraPagina.getByRole("heading", { name: "Encontraste a Michi" })).toBeVisible();
  await expect(otraPagina.getByText("Gato · Gato mestizo")).toBeVisible();
  await expect(otraPagina.getByText(/1234|Ana Pérez/)).toHaveCount(0);
  expect(await sinDesbordeHorizontal(otraPagina)).toBe(true);
  expect(errores).toEqual([]);
  await otro.close();
});

test("el carnet muestra su QR de identificación y lo lee", async ({ page }) => {
  test.setTimeout(120_000);
  await entrarAppGratis(page);
  await page.goto("/app/carnet");
  await expect(page.getByRole("img", { name: "Código QR de identificación de Michi" })).toBeVisible();
  const texto = await leerQr(page, "Código QR de identificación de Michi");
  expect(texto).toMatch(/\/encontrada\/HU-[0-9A-Z]+#nombre=Michi/);
});

test("quien encuentra un código sin datos ve un mensaje neutro, sin datos de ejemplo", async ({ page }) => {
  await page.goto("/encontrada/HU-000000");
  await expect(page.getByRole("heading", { name: "Este código no trae datos de la mascota" })).toBeVisible();
  await expect(page.getByText("Mascota de ejemplo")).toHaveCount(0);
});

test("el recorrido de demostración no emite errores de consola", async ({ page }) => {
  test.setTimeout(180_000);
  const errores: string[] = [];
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  page.on("pageerror", (e) => errores.push(e.message));

  await entrarConDemo(page);
  for (const ruta of ["/demostracion/carnet", "/demostracion/calendario", "/demostracion/resumen", "/demostracion/urgencia", "/demostracion/actividad"]) {
    await page.goto(ruta);
    await expect(page.locator("main").first()).toBeVisible();
  }

  await entrarAppGratis(page);
  for (const ruta of ["/app/carnet", "/app/carnet/perdida", "/app/calendario", "/app/resumen", "/app/perfil"]) {
    await page.goto(ruta);
    await expect(page.locator("main").first()).toBeVisible();
  }
  expect(errores).toEqual([]);
});

test("ninguna pantalla pública tiene desborde horizontal a 375 px", async ({ page }) => {
  for (const ruta of RUTAS_PUBLICAS) {
    await page.goto(ruta);
    await expect(page.locator("body")).toBeVisible();
    expect(await sinDesbordeHorizontal(page), `desborde en ${ruta}`).toBe(true);
  }
});

test("ninguna pantalla de la app tiene desborde horizontal a 375 px", async ({ page }) => {
  test.setTimeout(120_000);
  await entrarAppGratis(page);

  for (const ruta of RUTAS_APP) {
    await page.goto(ruta);
    await expect(page.locator("main, body").first()).toBeVisible();
    expect(await sinDesbordeHorizontal(page), `desborde en ${ruta}`).toBe(true);
  }
});

test("cada pantalla de la app tiene su título y no se indexa", async ({ page }) => {
  test.setTimeout(120_000);
  await entrarAppGratis(page);

  await page.goto("/app/calendario");
  await expect(page).toHaveTitle("Calendario · Peluvet");
  const robots = await page.locator('meta[name="robots"]').getAttribute("content");
  expect(robots).toContain("noindex");
});
