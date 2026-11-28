import { describe, expect, it } from "vitest";
import type { ConfigSupabase } from "./config";
import { consultarUsuarioSupabase, ErrorSupabase } from "./supabase";

const config: Pick<ConfigSupabase, "url" | "anonKey"> = {
  url: "https://ejemplo.supabase.co",
  anonKey: "clave-publica-de-prueba",
};

const TOKEN = "token-de-sesion-123456789012345";
const ID = "e1b8d5c6-bcdd-4112-85ef-048d649b94a1";

function respuesta(estado: number, cuerpo: unknown = {}): typeof fetch {
  return (async () => new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } })) as typeof fetch;
}

describe("consultarUsuarioSupabase", () => {
  it("con sesión válida devuelve el ID y el correo, y nada más", async () => {
    const r = await consultarUsuarioSupabase(config, TOKEN, respuesta(200, { id: ID, email: "dueña@ejemplo.com", aud: "authenticated" }));
    expect(r).toEqual({ id: ID, correo: "dueña@ejemplo.com" });
  });

  it("nunca devuelve el token en el resultado", async () => {
    const r = await consultarUsuarioSupabase(config, TOKEN, respuesta(200, { id: ID, email: "dueña@ejemplo.com" }));
    expect(JSON.stringify(r)).not.toContain(TOKEN);
  });

  it("envía el token del usuario y la clave pública, no la de servicio", async () => {
    let cabeceras: Record<string, string> = {};
    let url = "";
    const espia = (async (u: string, init: RequestInit) => {
      url = u;
      cabeceras = init.headers as Record<string, string>;
      return new Response(JSON.stringify({ id: ID, email: "dueña@ejemplo.com" }), { status: 200 });
    }) as typeof fetch;
    await consultarUsuarioSupabase(config, TOKEN, espia);
    expect(url).toBe("https://ejemplo.supabase.co/auth/v1/user");
    expect(cabeceras.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(cabeceras.apikey).toBe("clave-publica-de-prueba");
  });

  it("con token rechazado (401) devuelve null", async () => {
    expect(await consultarUsuarioSupabase(config, TOKEN, respuesta(401, {}))).toBeNull();
  });

  it("si el ID no tiene formato de usuario devuelve null", async () => {
    expect(await consultarUsuarioSupabase(config, TOKEN, respuesta(200, { id: "no-es-uuid", email: "a@b.com" }))).toBeNull();
  });

  it("si falta el correo devuelve null", async () => {
    expect(await consultarUsuarioSupabase(config, TOKEN, respuesta(200, { id: ID }))).toBeNull();
  });

  it("si Supabase falla (500) lanza un error, sin datos del usuario", async () => {
    await expect(consultarUsuarioSupabase(config, TOKEN, respuesta(500, {}))).rejects.toBeInstanceOf(ErrorSupabase);
  });
});
