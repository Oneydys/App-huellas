import { describe, expect, it } from "vitest";
import type { ConfigSupabase } from "./config";
import {
  cambiarContrasenaSupabase,
  iniciarSesionSupabase,
  pedirRecuperacionSupabase,
  registrarseSupabase,
  reenviarConfirmacionSupabase,
} from "./sesion";

const config: ConfigSupabase = {
  url: "https://ejemplo.supabase.co",
  anonKey: "clave-publica-de-prueba",
  serviceKey: "clave-de-servicio-de-prueba",
};

const URL_CONFIRMACION = "https://peluvet.ejemplo/acceso/confirmado";

/** Respuesta de Supabase con su código de error, como la devuelve GoTrue. */
function respuesta(estado: number, cuerpo: unknown = {}): typeof fetch {
  return (async () => new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } })) as typeof fetch;
}

function espia(estado: number, cuerpo: unknown = {}) {
  const llamadas: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    return new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { fn, llamadas };
}

const roto = (async () => {
  throw new TypeError("sin red");
}) as typeof fetch;

describe("inicio de sesión con correo sin confirmar", () => {
  it("distingue correo sin confirmar de contraseña incorrecta", async () => {
    const r = await iniciarSesionSupabase(config, "a@b.com", "clave", respuesta(400, { error_code: "email_not_confirmed" }));
    expect(r).toEqual({ ok: false, motivo: "no-confirmado" });
  });

  it("sigue respondiendo credenciales cuando el correo está confirmado y la contraseña no coincide", async () => {
    const r = await iniciarSesionSupabase(config, "a@b.com", "mal", respuesta(400, { error_code: "invalid_credentials" }));
    expect(r).toEqual({ ok: false, motivo: "credenciales" });
  });
});

describe("registro", () => {
  it("con confirmación activa no devuelve sesión y queda pendiente", async () => {
    const r = await registrarseSupabase(config, "a@b.com", "clave-segura-1", URL_CONFIRMACION, respuesta(200, { id: "u1", email: "a@b.com" }));
    expect(r).toEqual({ ok: true, confirmacionPendiente: true });
  });

  it("si Supabase devuelve sesión, la confirmación ya no está pendiente", async () => {
    const r = await registrarseSupabase(config, "a@b.com", "clave-segura-1", URL_CONFIRMACION, respuesta(200, { access_token: "token-valido-123456789012" }));
    expect(r).toEqual({ ok: true, confirmacionPendiente: false });
  });

  it("un correo que ya existe responde igual que un alta nueva", async () => {
    const r = await registrarseSupabase(config, "a@b.com", "clave-segura-1", URL_CONFIRMACION, respuesta(422, { error_code: "user_already_exists" }));
    expect(r).toEqual({ ok: true, confirmacionPendiente: true });
  });

  it("contraseña débil se informa como tal", async () => {
    const r = await registrarseSupabase(config, "a@b.com", "12345678", URL_CONFIRMACION, respuesta(422, { error_code: "weak_password" }));
    expect(r).toEqual({ ok: false, motivo: "contrasena-debil" });
  });

  it("si la red falla responde servicio", async () => {
    const r = await registrarseSupabase(config, "a@b.com", "clave-segura-1", URL_CONFIRMACION, roto);
    expect(r).toEqual({ ok: false, motivo: "servicio" });
  });

  it("con el límite de correos saturado responde limite, no servicio", async () => {
    const r = await registrarseSupabase(config, "a@b.com", "clave-segura-1", URL_CONFIRMACION, respuesta(429, { error_code: "over_email_send_rate_limit" }));
    expect(r).toEqual({ ok: false, motivo: "limite" });
  });

  it("usa la clave pública, la ruta de alta y la dirección de confirmación", async () => {
    const { fn, llamadas } = espia(200, { id: "u1" });
    await registrarseSupabase(config, "a@b.com", "clave-segura-1", URL_CONFIRMACION, fn);
    expect(llamadas[0].url).toBe(`https://ejemplo.supabase.co/auth/v1/signup?redirect_to=${encodeURIComponent(URL_CONFIRMACION)}`);
    const cabeceras = llamadas[0].init.headers as Record<string, string>;
    expect(cabeceras.apikey).toBe("clave-publica-de-prueba");
    expect(Object.values(cabeceras)).not.toContain("clave-de-servicio-de-prueba");
  });
});

describe("recuperación de contraseña", () => {
  it("responde igual exista o no el correo (éxito o 400 de Supabase)", async () => {
    expect(await pedirRecuperacionSupabase(config, "a@b.com", URL_CONFIRMACION, respuesta(200, {}))).toEqual({ ok: true });
    expect(await pedirRecuperacionSupabase(config, "nadie@b.com", URL_CONFIRMACION, respuesta(400, {}))).toEqual({ ok: true });
  });

  it("si la red falla responde servicio", async () => {
    expect(await pedirRecuperacionSupabase(config, "a@b.com", URL_CONFIRMACION, roto)).toEqual({ ok: false, motivo: "servicio" });
  });

  it("con el servicio de correo saturado responde limite", async () => {
    expect(await pedirRecuperacionSupabase(config, "a@b.com", URL_CONFIRMACION, respuesta(429, { error_code: "over_email_send_rate_limit" }))).toEqual({ ok: false, motivo: "limite" });
  });

  it("envía a la ruta de recuperación con la dirección de retorno", async () => {
    const { fn, llamadas } = espia(200, {});
    await pedirRecuperacionSupabase(config, "a@b.com", URL_CONFIRMACION, fn);
    expect(llamadas[0].url).toContain("/auth/v1/recover?redirect_to=");
    expect(JSON.parse(String(llamadas[0].init.body))).toEqual({ email: "a@b.com" });
  });
});

describe("reenvío de confirmación", () => {
  it("envía el tipo signup a la ruta de reenvío", async () => {
    const { fn, llamadas } = espia(200, {});
    expect(await reenviarConfirmacionSupabase(config, "a@b.com", URL_CONFIRMACION, fn)).toEqual({ ok: true });
    expect(llamadas[0].url).toContain("/auth/v1/resend?redirect_to=");
    expect(JSON.parse(String(llamadas[0].init.body))).toEqual({ type: "signup", email: "a@b.com" });
  });
});

describe("cambio de contraseña con el enlace de recuperación", () => {
  it("con token válido cambia la contraseña y usa el token solo en la cabecera", async () => {
    const { fn, llamadas } = espia(200, {});
    const r = await cambiarContrasenaSupabase(config, "token-recuperacion-123456", "clave-nueva-1", fn);
    expect(r).toEqual({ ok: true });
    expect(llamadas[0].url).toBe("https://ejemplo.supabase.co/auth/v1/user");
    expect(llamadas[0].init.method).toBe("PUT");
    const cabeceras = llamadas[0].init.headers as Record<string, string>;
    expect(cabeceras.Authorization).toBe("Bearer token-recuperacion-123456");
    expect(Object.values(cabeceras)).not.toContain("clave-de-servicio-de-prueba");
  });

  it("con un enlace caducado responde enlace-caducado", async () => {
    const r = await cambiarContrasenaSupabase(config, "token-viejo-1234567890", "clave-nueva-1", respuesta(401, {}));
    expect(r).toEqual({ ok: false, motivo: "enlace-caducado" });
  });

  it("con contraseña débil responde contrasena-debil", async () => {
    const r = await cambiarContrasenaSupabase(config, "token-recuperacion-123456", "12345678", respuesta(422, { error_code: "weak_password" }));
    expect(r).toEqual({ ok: false, motivo: "contrasena-debil" });
  });
});
