import "server-only";
import { COOKIE_SESION } from "./acceso";
import type { ConfigSupabase } from "./config";

type ConfigAuth = Pick<ConfigSupabase, "url" | "anonKey">;

/**
 * Inicio de sesión con correo y contraseña contra Supabase Auth (solo servidor).
 * No envía enlaces ni códigos por correo. Nunca devuelve ni registra la contraseña ni las claves.
 */

const TIEMPO_MAXIMO_MS = 8000;
const CADUCIDAD_POR_DEFECTO_S = 3600;

export type ResultadoSesion =
  | { ok: true; token: string; caduca: number }
  | { ok: false; motivo: "credenciales" | "servicio" | "no-confirmado" };

/** Llamada a Supabase Auth con la clave pública. Nunca usa la clave de servicio. */
async function llamarAuth(
  config: ConfigAuth,
  ruta: string,
  metodo: "POST" | "PUT",
  cuerpo: Record<string, unknown>,
  fetchFn: typeof fetch,
  tokenAcceso?: string,
): Promise<Response | null> {
  try {
    return await fetchFn(`${config.url}${ruta}`, {
      method: metodo,
      headers: {
        apikey: config.anonKey,
        "Content-Type": "application/json",
        ...(tokenAcceso ? { Authorization: `Bearer ${tokenAcceso}` } : {}),
      },
      body: JSON.stringify(cuerpo),
      cache: "no-store",
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
  } catch {
    return null;
  }
}

/** Código de error de Supabase (error_code) de una respuesta, o "" si no trae. */
async function codigoError(res: Response): Promise<string> {
  const cuerpo = (await res.json().catch(() => null)) as { error_code?: unknown } | null;
  return typeof cuerpo?.error_code === "string" ? cuerpo.error_code : "";
}

/** Pide a Supabase un token con correo y contraseña. Supabase responde 400 si los datos no coinciden. */
export async function iniciarSesionSupabase(
  config: ConfigAuth,
  correo: string,
  contrasena: string,
  fetchFn: typeof fetch = fetch,
): Promise<ResultadoSesion> {
  const res = await llamarAuth(config, "/auth/v1/token?grant_type=password", "POST", { email: correo, password: contrasena }, fetchFn);
  if (!res) return { ok: false, motivo: "servicio" };

  if (res.status === 400 || res.status === 401) {
    // Supabase distingue el correo sin confirmar; la contraseña ya fue correcta en ese caso.
    if ((await codigoError(res)) === "email_not_confirmed") return { ok: false, motivo: "no-confirmado" };
    return { ok: false, motivo: "credenciales" };
  }
  if (!res.ok) return { ok: false, motivo: "servicio" };

  const cuerpo = (await res.json().catch(() => null)) as { access_token?: unknown; expires_in?: unknown } | null;
  if (!cuerpo || typeof cuerpo.access_token !== "string" || cuerpo.access_token === "") {
    return { ok: false, motivo: "servicio" };
  }
  const caduca = typeof cuerpo.expires_in === "number" && cuerpo.expires_in > 0 ? cuerpo.expires_in : CADUCIDAD_POR_DEFECTO_S;
  return { ok: true, token: cuerpo.access_token, caduca };
}

/** Opciones de la cookie de sesión. httpOnly: el navegador no la puede leer desde el código de la página. */
export function opcionesCookieSesion(caduca: number, produccion: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: produccion,
    path: "/",
    maxAge: caduca,
  };
}

/**
 * Pide a Supabase cerrar la sesión de este token ("local": solo este dispositivo, no todos).
 * Devuelve false si no se pudo; en ese caso la cookie se borra igual y el token caduca solo.
 */
export async function cerrarSesionSupabase(config: ConfigAuth, token: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchFn(`${config.url}/auth/v1/logout?scope=local`, {
      method: "POST",
      headers: { apikey: config.anonKey, Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type ResultadoRegistro =
  | { ok: true; confirmacionPendiente: boolean }
  | { ok: false; motivo: "contrasena-debil" | "datos" | "servicio" | "limite" };

/** Resultado de pedir un correo (recuperación o reenvío). "limite": el servicio de correo está saturado. */
export type ResultadoEnvio = { ok: true } | { ok: false; motivo: "limite" | "servicio" };

function resultadoEnvio(res: Response | null): ResultadoEnvio {
  if (!res) return { ok: false, motivo: "servicio" };
  if (res.ok || res.status === 400 || res.status === 422) return { ok: true };
  if (res.status === 429) return { ok: false, motivo: "limite" };
  return { ok: false, motivo: "servicio" };
}

/**
 * Crea una cuenta. Con confirmación de correo activa, Supabase no devuelve sesión y envía un enlace.
 * Si el correo ya existe, responde igual que un alta nueva: así nadie puede saber qué correos tienen cuenta.
 */
export async function registrarseSupabase(
  config: ConfigAuth,
  correo: string,
  contrasena: string,
  urlConfirmacion: string,
  fetchFn: typeof fetch = fetch,
): Promise<ResultadoRegistro> {
  const ruta = `/auth/v1/signup?redirect_to=${encodeURIComponent(urlConfirmacion)}`;
  const res = await llamarAuth(config, ruta, "POST", { email: correo, password: contrasena }, fetchFn);
  if (!res) return { ok: false, motivo: "servicio" };
  if (res.status === 429) return { ok: false, motivo: "limite" };

  if (res.ok) {
    const cuerpo = (await res.json().catch(() => null)) as { access_token?: unknown } | null;
    return { ok: true, confirmacionPendiente: typeof cuerpo?.access_token !== "string" };
  }
  const codigo = await codigoError(res);
  if (codigo === "user_already_exists" || codigo === "email_exists") return { ok: true, confirmacionPendiente: true };
  if (codigo === "weak_password") return { ok: false, motivo: "contrasena-debil" };
  if (res.status === 400 || res.status === 422) return { ok: false, motivo: "datos" };
  return { ok: false, motivo: "servicio" };
}

/** Pide el enlace para cambiar la contraseña. Responde igual exista o no el correo. */
export async function pedirRecuperacionSupabase(
  config: ConfigAuth,
  correo: string,
  urlRetorno: string,
  fetchFn: typeof fetch = fetch,
): Promise<ResultadoEnvio> {
  const res = await llamarAuth(config, `/auth/v1/recover?redirect_to=${encodeURIComponent(urlRetorno)}`, "POST", { email: correo }, fetchFn);
  return resultadoEnvio(res);
}

/** Vuelve a enviar el correo de confirmación. Responde igual exista o no el correo. */
export async function reenviarConfirmacionSupabase(
  config: ConfigAuth,
  correo: string,
  urlConfirmacion: string,
  fetchFn: typeof fetch = fetch,
): Promise<ResultadoEnvio> {
  const ruta = `/auth/v1/resend?redirect_to=${encodeURIComponent(urlConfirmacion)}`;
  const res = await llamarAuth(config, ruta, "POST", { type: "signup", email: correo }, fetchFn);
  return resultadoEnvio(res);
}

export type ResultadoCambio = { ok: true } | { ok: false; motivo: "enlace-caducado" | "contrasena-debil" | "servicio" };

/** Cambia la contraseña con el token que llegó en el enlace de recuperación. */
export async function cambiarContrasenaSupabase(
  config: ConfigAuth,
  tokenAcceso: string,
  contrasena: string,
  fetchFn: typeof fetch = fetch,
): Promise<ResultadoCambio> {
  const res = await llamarAuth(config, "/auth/v1/user", "PUT", { password: contrasena }, fetchFn, tokenAcceso);
  if (!res) return { ok: false, motivo: "servicio" };
  if (res.ok) return { ok: true };
  const codigo = await codigoError(res);
  if (codigo === "weak_password") return { ok: false, motivo: "contrasena-debil" };
  if (res.status === 401 || res.status === 403) return { ok: false, motivo: "enlace-caducado" };
  return { ok: false, motivo: "servicio" };
}

export { COOKIE_SESION };
