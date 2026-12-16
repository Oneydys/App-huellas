import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { configuracionFaltante, leerSupabase } from "./config";

/**
 * Pruebas de RLS y de permisos con dos cuentas reales de PRUEBA de tu proyecto de Supabase de desarrollo.
 * Nunca uses tu proyecto de producción. Se saltan (skip) si falta alguna variable.
 *
 * Variables:
 *   SUPABASE_URL, SUPABASE_ANON_KEY                         → necesarias para todo.
 *   PRUEBA_RLS_CORREO_A, PRUEBA_RLS_CLAVE_A, PRUEBA_RLS_CORREO_B, PRUEBA_RLS_CLAVE_B → las dos cuentas de prueba.
 *   PRUEBA_RLS_ID_A, PRUEBA_RLS_ID_B                        → los UUID de esas cuentas. Deben coincidir exactamente
 *                                                             con los usuarios que devuelve el login.
 *   SUPABASE_SERVICE_ROLE_KEY                               → solo para el bloque 2 (siembra de datos de prueba).
 *
 * Controles de seguridad (antes de cualquier escritura):
 *   - SUPABASE_URL debe ser el proyecto vvijgwtlcdwiryplospl (peluvet-desarrollo). Si no, la suite aborta.
 *   - Los UUID de PRUEBA_RLS_ID_A/B deben coincidir con los de las cuentas que hacen login. Si no, la suite aborta.
 *   - Si falta una variable, la suite se salta (no escribe nada). Así `npm test` sin configuración sigue en verde.
 *
 * Bloque 1 (sin clave de servicio): los permisos se comprueban con las dos cuentas, sin filas de prueba.
 * Bloque 2 (con clave de servicio): siembra filas de prueba con service_role, y comprueba RLS y cascada sobre ellas.
 *
 * Criterio (supabase/ARQUITECTURA-SINCRONIZACION.md): authenticated solo LEE por RLS. Toda escritura
 * directa se rechaza. La única escritura del cliente es marcar_mascota_eliminada.
 * La clave de servicio se usa solo aquí, en el archivo de pruebas. La app no la usa para sincronizar.
 *
 * Las filas que crean las pruebas son de las cuentas de prueba. Nada se borra físicamente:
 * el borrado es lógico y queda como historial. Ver supabase/ARQUITECTURA-SINCRONIZACION.md (limpieza de pruebas).
 */

const config = leerSupabase();
const variablesCuentas = ["PRUEBA_RLS_CORREO_A", "PRUEBA_RLS_CLAVE_A", "PRUEBA_RLS_CORREO_B", "PRUEBA_RLS_CLAVE_B", "PRUEBA_RLS_ID_A", "PRUEBA_RLS_ID_B"];

/** Único proyecto donde estas pruebas pueden escribir: el de desarrollo (peluvet-desarrollo). */
const REF_PROYECTO_DESARROLLO = "vvijgwtlcdwiryplospl";

/**
 * Comprobaciones que deben pasar ANTES de cualquier petición que escriba. Si fallan, la suite
 * se aborta (error) y no se escribe nada. Si falta una variable, la suite se salta (skip), como antes.
 */
function comprobarProyecto(url: string): void {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    host = "";
  }
  if (host !== `${REF_PROYECTO_DESARROLLO}.supabase.co`) {
    throw new Error(`SUPABASE_URL no es el proyecto de desarrollo esperado (${REF_PROYECTO_DESARROLLO}). Se aborta sin escribir.`);
  }
}

function comprobarCuentas(a: Sesion, b: Sesion): void {
  const idA = (process.env.PRUEBA_RLS_ID_A ?? "").trim().toLowerCase();
  const idB = (process.env.PRUEBA_RLS_ID_B ?? "").trim().toLowerCase();
  if (idA === "" || idB === "") {
    throw new Error("Faltan PRUEBA_RLS_ID_A o PRUEBA_RLS_ID_B. Se aborta sin escribir.");
  }
  if (a.id.toLowerCase() !== idA || b.id.toLowerCase() !== idB) {
    throw new Error("Los ids de las cuentas no coinciden con PRUEBA_RLS_ID_A/B. Se aborta sin escribir.");
  }
  if (idA === idB) {
    throw new Error("PRUEBA_RLS_ID_A y PRUEBA_RLS_ID_B deben ser cuentas distintas. Se aborta sin escribir.");
  }
}

/** Login y comprobaciones de identidad, en este orden, antes de cualquier escritura. */
async function prepararCuentas(): Promise<{ a: Sesion; b: Sesion }> {
  if (!config) throw new Error("Falta configuración de Supabase.");
  comprobarProyecto(config.url);
  const a = await iniciarSesion(process.env.PRUEBA_RLS_CORREO_A ?? "", process.env.PRUEBA_RLS_CLAVE_A ?? "");
  const b = await iniciarSesion(process.env.PRUEBA_RLS_CORREO_B ?? "", process.env.PRUEBA_RLS_CLAVE_B ?? "");
  comprobarCuentas(a, b);
  return { a, b };
}
const servicio = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const faltanBase = [
  ...configuracionFaltante("supabase"),
  ...variablesCuentas.filter((nombre) => (process.env[nombre] ?? "").trim() === ""),
];
const faltanServicio = servicio.trim() === "" ? ["SUPABASE_SERVICE_ROLE_KEY"] : [];

interface Sesion {
  token: string;
  id: string;
}

async function iniciarSesion(correo: string, clave: string): Promise<Sesion> {
  if (!config) throw new Error("Falta configuración de Supabase.");
  const res = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: config.anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email: correo, password: clave }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`No se pudo iniciar sesión con una cuenta de prueba (${res.status}).`);
  const datos = (await res.json()) as { access_token: string; user: { id: string } };
  return { token: datos.access_token, id: datos.user.id };
}

// Llamada REST como un usuario concreto (clave anon + token del usuario).
async function rest(
  ruta: string,
  token: string,
  opciones: { metodo?: string; cuerpo?: unknown; representacion?: boolean } = {},
): Promise<Response> {
  if (!config) throw new Error("Falta configuración de Supabase.");
  const cabeceras: Record<string, string> = {
    apikey: config.anonKey,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  if (opciones.representacion) cabeceras.Prefer = "return=representation";
  return fetch(`${config.url}/rest/v1/${ruta}`, {
    method: opciones.metodo ?? "GET",
    headers: cabeceras,
    body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
    cache: "no-store",
  });
}

// ---------------------------------------------------------------------------
// Bloque 1: sin clave de servicio. Solo cuentas de prueba.
// ---------------------------------------------------------------------------

describe.skipIf(faltanBase.length > 0)("permisos con las cuentas de prueba (sin clave de servicio)", () => {
  let a: Sesion;
  let b: Sesion;
  const idInexistente = "00000000-0000-4000-8000-000000000000";

  beforeAll(async () => {
    ({ a, b } = await prepararCuentas());
  });

  it("B no puede crear una mascota a nombre de A", async () => {
    const res = await rest("mascotas", b.token, {
      metodo: "POST",
      cuerpo: { id: crypto.randomUUID(), user_id: a.id, nombre: "Suplantada", especie: "gato", nacimiento: "2020-01-01", personaje: "europeo" },
    });
    expect(res.ok).toBe(false);
    expect(await res.text()).toContain("42501");
  });

  it("A no puede editar ni borrar mascotas, aunque el id no exista (el permiso se corta antes)", async () => {
    const editar = await rest(`mascotas?id=eq.${idInexistente}`, a.token, { metodo: "PATCH", representacion: true, cuerpo: { raza: "X" } });
    expect(editar.ok).toBe(false);
    expect(await editar.text()).toContain("42501");

    const borrar = await rest(`mascotas?id=eq.${idInexistente}`, a.token, { metodo: "DELETE" });
    expect(borrar.ok).toBe(false);
    expect(await borrar.text()).toContain("42501");
  });

  it("A no puede escribir registros ni cuidados, aunque el id no exista", async () => {
    const registros = await rest(`registros?id=eq.${idInexistente}`, a.token, { metodo: "PATCH", representacion: true, cuerpo: { datos: { kg: 1 } } });
    expect(registros.ok).toBe(false);
    expect(await registros.text()).toContain("42501");

    const cuidados = await rest(`cuidados?id=eq.${idInexistente}`, a.token, { metodo: "DELETE" });
    expect(cuidados.ok).toBe(false);
    expect(await cuidados.text()).toContain("42501");
  });

  it("la función de borrado no encuentra una mascota inexistente (no hay borrado sin propiedad)", async () => {
    const res = await rest("rpc/marcar_mascota_eliminada", b.token, { metodo: "POST", cuerpo: { p_id: idInexistente } });
    expect(res.ok).toBe(false);
    expect(await res.text()).toContain("P0002");
  });

  it("accesos: cada cuenta solo ve sus propias filas", async () => {
    const res = await rest("accesos?select=user_id", a.token);
    const filas = (await res.json()) as Array<{ user_id: string }>;
    for (const fila of filas) {
      expect(fila.user_id).toBe(a.id);
    }
  });

  it("accesos: un cliente no puede escribir accesos", async () => {
    const res = await rest("accesos", a.token, { metodo: "POST", cuerpo: { user_id: a.id, plan: "pro", activo: true } });
    expect(res.ok).toBe(false);
  });

  it("compras: ningún cliente puede leer ni escribir compras", async () => {
    const lectura = await rest("compras?select=transaccion", a.token);
    const datos = lectura.ok ? ((await lectura.json()) as unknown[]) : [];
    expect(datos).toHaveLength(0);

    const escritura = await rest("compras", a.token, {
      metodo: "POST",
      cuerpo: {
        transaccion: "HP-PRUEBA-RLS",
        correo_hash: "a".repeat(64),
        evento: "PURCHASE_APPROVED",
        estado: "activa",
        recibido_en: new Date().toISOString(),
      },
    });
    expect(escritura.ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Bloque 2: con clave de servicio. Siembra filas de prueba y comprueba RLS, cascada y mecanismo del servidor.
// ---------------------------------------------------------------------------

describe.skipIf(faltanBase.length > 0 || faltanServicio.length > 0)("RLS y cascada con filas de prueba (con clave de servicio)", () => {
  let a: Sesion;
  let b: Sesion;
  let mascotaId = "";
  let registroId = "";
  let cuidadoId = "";

  // Siembra de datos de prueba con la clave de servicio. Solo en este archivo de pruebas.
  async function sembrar(tabla: string, cuerpo: unknown): Promise<Array<Record<string, unknown>>> {
    if (!config) throw new Error("Falta configuración de Supabase.");
    const res = await fetch(`${config.url}/rest/v1/${tabla}`, {
      method: "POST",
      headers: { apikey: servicio, Authorization: `Bearer ${servicio}`, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify(cuerpo),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`No se pudo sembrar ${tabla} (${res.status}).`);
    return (await res.json()) as Array<Record<string, unknown>>;
  }

  beforeAll(async () => {
    // Antes de sembrar: si el proyecto o las cuentas no coinciden, la suite aborta sin escribir.
    ({ a, b } = await prepararCuentas());
    const [mascota] = await sembrar("mascotas", {
      user_id: a.id,
      nombre: "Prueba RLS",
      especie: "perro",
      raza: "",
      nacimiento: "2020-01-01",
      nacimiento_aproximado: true,
      personaje: "europeo",
    });
    mascotaId = String(mascota.id);
    const [registro] = await sembrar("registros", { id: crypto.randomUUID(), user_id: a.id, mascota_id: mascotaId, tipo: "peso", fecha: "2020-01-01", datos: { kg: 5 } });
    registroId = String(registro.id);
    const [cuidado] = await sembrar("cuidados", { id: crypto.randomUUID(), user_id: a.id, mascota_id: mascotaId, categoria: "vacuna", fecha: "2020-01-01", datos: { titulo: "Prueba" } });
    cuidadoId = String(cuidado.id);
  });

  // Limpieza: borrado lógico de la mascota de prueba (nunca borrado físico).
  afterAll(async () => {
    if (mascotaId && a) await rest("rpc/marcar_mascota_eliminada", a.token, { metodo: "POST", cuerpo: { p_id: mascotaId } });
  });

  it("lectura: A ve su mascota; B no ve la de A ni sus registros ni cuidados", async () => {
    const propia = (await (await rest(`mascotas?id=eq.${mascotaId}&select=id`, a.token)).json()) as unknown[];
    expect(propia).toHaveLength(1);
    const ajena = (await (await rest(`mascotas?id=eq.${mascotaId}&select=id`, b.token)).json()) as unknown[];
    expect(ajena).toHaveLength(0);
    const registros = (await (await rest(`registros?mascota_id=eq.${mascotaId}&select=id`, b.token)).json()) as unknown[];
    const cuidados = (await (await rest(`cuidados?mascota_id=eq.${mascotaId}&select=id`, b.token)).json()) as unknown[];
    expect(registros).toHaveLength(0);
    expect(cuidados).toHaveLength(0);
  });

  it("escritura directa: A no puede editar sus datos, ni version, ni actualizada_en, ni cambiar el dueño", async () => {
    const casos: Array<{ ruta: string; cuerpo: object }> = [
      { ruta: `mascotas?id=eq.${mascotaId}`, cuerpo: { raza: "Mestizo" } },
      { ruta: `mascotas?id=eq.${mascotaId}`, cuerpo: { version: 99 } },
      { ruta: `mascotas?id=eq.${mascotaId}`, cuerpo: { actualizada_en: "2000-01-01T00:00:00Z" } },
      { ruta: `mascotas?id=eq.${mascotaId}`, cuerpo: { user_id: b.id } },
      { ruta: `registros?id=eq.${registroId}`, cuerpo: { datos: { kg: 9 } } },
      { ruta: `registros?id=eq.${registroId}`, cuerpo: { user_id: b.id } },
      { ruta: `cuidados?id=eq.${cuidadoId}`, cuerpo: { datos: { titulo: "Cambio" } } },
    ];
    for (const { ruta, cuerpo } of casos) {
      const res = await rest(ruta, a.token, { metodo: "PATCH", representacion: true, cuerpo });
      expect(res.ok).toBe(false);
      expect(await res.text()).toContain("42501");
    }
  });

  it("escritura directa: B no puede editar la mascota, el registro ni el cuidado de A, ni crear registros en ella", async () => {
    const editarMascota = await rest(`mascotas?id=eq.${mascotaId}`, b.token, { metodo: "PATCH", representacion: true, cuerpo: { nombre: "Cambio ajeno" } });
    expect(editarMascota.ok).toBe(false);
    expect(await editarMascota.text()).toContain("42501");

    const editarRegistro = await rest(`registros?id=eq.${registroId}`, b.token, { metodo: "PATCH", representacion: true, cuerpo: { datos: { kg: 1 } } });
    expect(editarRegistro.ok).toBe(false);

    const crear = await rest("registros", b.token, {
      metodo: "POST",
      cuerpo: { id: crypto.randomUUID(), user_id: b.id, mascota_id: mascotaId, tipo: "peso", fecha: "2020-01-02", datos: { kg: 3 } },
    });
    expect(crear.ok).toBe(false);
    expect(await crear.text()).toContain("42501");

    const nombre = (await (await rest(`mascotas?id=eq.${mascotaId}&select=nombre`, a.token)).json()) as Array<{ nombre: string }>;
    expect(nombre[0]?.nombre).toBe("Prueba RLS");
  });

  it("nadie puede borrar físicamente una mascota ni sus registros", async () => {
    const mascota = await rest(`mascotas?id=eq.${mascotaId}`, a.token, { metodo: "DELETE" });
    expect(mascota.ok).toBe(false);
    expect(await mascota.text()).toContain("42501");

    const registro = await rest(`registros?id=eq.${registroId}`, a.token, { metodo: "DELETE" });
    expect(registro.ok).toBe(false);
    expect(await registro.text()).toContain("42501");

    const restantes = (await (await rest(`mascotas?id=eq.${mascotaId}&select=id`, a.token)).json()) as unknown[];
    expect(restantes).toHaveLength(1);
  });

  it("borrado lógico: B no puede borrar la mascota de A con la función", async () => {
    const res = await rest("rpc/marcar_mascota_eliminada", b.token, { metodo: "POST", cuerpo: { p_id: mascotaId } });
    expect(res.ok).toBe(false);
    const filas = (await (await rest(`mascotas?id=eq.${mascotaId}&select=eliminada_en`, a.token)).json()) as Array<{ eliminada_en: string | null }>;
    expect(filas[0]?.eliminada_en).toBeNull();
  });

  // Una sola mascota extra para cascada y no recuperación: menos filas de prueba por ejecución.
  it("borrado lógico: A borra en cascada (versión 2), y no puede recuperar la mascota quitando eliminada_en", async () => {
    const [nueva] = await sembrar("mascotas", { id: crypto.randomUUID(), user_id: a.id, nombre: "Prueba borrado", especie: "perro", nacimiento: "2020-01-01", personaje: "beagle" });
    const idRegistro = crypto.randomUUID();
    const idCuidado = crypto.randomUUID();
    await sembrar("registros", { id: idRegistro, user_id: a.id, mascota_id: nueva.id, tipo: "peso", fecha: "2020-01-01", datos: { kg: 2 } });
    await sembrar("cuidados", { id: idCuidado, user_id: a.id, mascota_id: nueva.id, categoria: "vacuna", fecha: "2020-01-01", datos: { titulo: "Prueba" } });

    const borrar = await rest("rpc/marcar_mascota_eliminada", a.token, { metodo: "POST", cuerpo: { p_id: nueva.id } });
    expect(borrar.ok).toBe(true);

    const mascota = (await (await rest(`mascotas?id=eq.${nueva.id}&select=eliminada_en,version`, a.token)).json()) as Array<{ eliminada_en: string | null; version: number }>;
    expect(mascota[0]?.eliminada_en).not.toBeNull();
    expect(mascota[0]?.version).toBe(2);
    const registro = (await (await rest(`registros?id=eq.${idRegistro}&select=eliminada_en,version`, a.token)).json()) as Array<{ eliminada_en: string | null; version: number }>;
    expect(registro[0]?.eliminada_en).not.toBeNull();
    expect(registro[0]?.version).toBe(2);
    const cuidado = (await (await rest(`cuidados?id=eq.${idCuidado}&select=eliminada_en,version`, a.token)).json()) as Array<{ eliminada_en: string | null; version: number }>;
    expect(cuidado[0]?.eliminada_en).not.toBeNull();
    expect(cuidado[0]?.version).toBe(2);

    const recuperar = await rest(`mascotas?id=eq.${nueva.id}`, a.token, { metodo: "PATCH", representacion: true, cuerpo: { eliminada_en: null } });
    expect(recuperar.ok).toBe(false);
    expect(await recuperar.text()).toContain("42501");
  });

  it("servidor: la clave de servicio sí puede escribir version (mecanismo del servidor)", async () => {
    const res = await fetch(`${config?.url}/rest/v1/mascotas?id=eq.${mascotaId}`, {
      method: "PATCH",
      headers: { apikey: servicio, Authorization: `Bearer ${servicio}`, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ version: 5 }),
      cache: "no-store",
    });
    expect(res.ok).toBe(true);
    const filas = (await res.json()) as Array<{ version: number }>;
    expect(filas[0]?.version).toBe(5);
  });
});
