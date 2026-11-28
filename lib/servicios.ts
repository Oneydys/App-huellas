import { z } from "zod";

/**
 * ═══ PUNTOS DE CONEXIÓN ═══
 * Esta plantilla NO usa servicios reales. Cada función de este archivo tiene una
 * implementación local; quien compra la plantilla las reemplaza por su propio proveedor
 * (por ejemplo Supabase Auth, Hotmart, Resend) sin tocar las pantallas.
 */
export type ResultadoServicio = { ok: true } | { ok: false; error: string };

export const correoSchema = z
  .string()
  .trim()
  .min(1, { error: "Escribe tu correo." })
  .pipe(z.email({ error: "Revisa tu correo: debería verse como nombre@correo.com." }));

const pausa = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Acceso a la cuenta. Local: solo valida el formato del correo; no envía nada. */
export async function solicitarAcceso(correo: string): Promise<ResultadoServicio> {
  const r = correoSchema.safeParse(correo);
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? "Revisa tu correo." };
  await pausa(350);
  return { ok: true };
}

export type PeriodoPlan = "mensual" | "anual";

/** Inicio de suscripción. Local: no cobra ni abre ninguna pasarela de pago. */
export async function iniciarSuscripcion(periodo: PeriodoPlan): Promise<ResultadoServicio> {
  void periodo;
  await pausa(350);
  return { ok: true };
}

/**
 * Inicio de sesión con correo y contraseña (Supabase Auth, a través de /api/acceso).
 * Si las variables de Supabase no están definidas, responde que no está activo: la demo sigue igual.
 */
export async function iniciarSesionConContrasena(correo: string, contrasena: string): Promise<ResultadoServicio> {
  const r = correoSchema.safeParse(correo);
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? "Revisa tu correo." };
  if (contrasena === "") return { ok: false, error: "Escribe tu contraseña." };
  try {
    const res = await fetch("/api/acceso", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ correo: r.data, contrasena }),
      cache: "no-store",
    });
    if (res.ok) return { ok: true };
    if (res.status === 401) return { ok: false, error: "Correo o contraseña incorrectos." };
    if (res.status === 403) return { ok: false, error: "Tu correo todavía no está confirmado. Revisa tu bandeja de entrada y la carpeta de spam." };
    if (res.status === 503) return { ok: false, error: "El inicio de sesión con contraseña no está activo en este dispositivo." };
    return { ok: false, error: "No pudimos conectar. Inténtalo otra vez." };
  } catch {
    return { ok: false, error: "Sin conexión. Revisa tu internet y vuelve a intentarlo." };
  }
}

/** Llamada JSON a una ruta de acceso. Devuelve el estado HTTP y el código de error, si lo hay. */
async function llamarAcceso(ruta: string, cuerpo: object): Promise<{ estado: number; error?: string } | null> {
  try {
    const res = await fetch(ruta, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
      cache: "no-store",
    });
    const datos = (await res.json().catch(() => null)) as { error?: unknown } | null;
    return { estado: res.status, error: typeof datos?.error === "string" ? datos.error : undefined };
  } catch {
    return null;
  }
}

const SIN_CONEXION = "Sin conexión. Revisa tu internet y vuelve a intentarlo.";
const LIMITE_CORREOS = "Hemos enviado demasiados correos seguidos. Espera unos minutos y vuelve a intentarlo.";

/** Crea una cuenta con correo y contraseña. Supabase envía el correo de confirmación. */
export async function registrarse(correo: string, contrasena: string): Promise<ResultadoServicio> {
  const r = correoSchema.safeParse(correo);
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? "Revisa tu correo." };
  if (contrasena.length < 8) return { ok: false, error: "La contraseña debe tener al menos 8 caracteres." };
  const res = await llamarAcceso("/api/acceso/registro", { correo: r.data, contrasena });
  if (!res) return { ok: false, error: SIN_CONEXION };
  if (res.estado === 429) return { ok: false, error: LIMITE_CORREOS };
  if (res.estado === 422 && res.error === "contrasena-debil") return { ok: false, error: "La contraseña es demasiado débil. Usa letras y números." };
  if (res.estado === 422) return { ok: false, error: "Revisa tu correo y tu contraseña." };
  if (res.estado === 503) return { ok: false, error: "El registro no está activo en este dispositivo." };
  if (res.estado !== 200) return { ok: false, error: "No pudimos crear la cuenta. Inténtalo otra vez." };
  return { ok: true };
}

/** Pide el enlace para cambiar la contraseña. Responde igual exista o no el correo. */
export async function pedirRecuperacion(correo: string): Promise<ResultadoServicio> {
  const r = correoSchema.safeParse(correo);
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? "Revisa tu correo." };
  const res = await llamarAcceso("/api/acceso/recuperar", { correo: r.data });
  if (!res) return { ok: false, error: SIN_CONEXION };
  if (res.estado === 429) return { ok: false, error: LIMITE_CORREOS };
  if (res.estado !== 200) return { ok: false, error: "No pudimos enviar el enlace. Inténtalo otra vez." };
  return { ok: true };
}

/** Vuelve a enviar el correo de confirmación. Responde igual exista o no el correo. */
export async function reenviarConfirmacion(correo: string): Promise<ResultadoServicio> {
  const r = correoSchema.safeParse(correo);
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? "Revisa tu correo." };
  const res = await llamarAcceso("/api/acceso/reenviar", { correo: r.data });
  if (!res) return { ok: false, error: SIN_CONEXION };
  if (res.estado === 429) return { ok: false, error: LIMITE_CORREOS };
  if (res.estado !== 200) return { ok: false, error: "No pudimos reenviar el correo. Inténtalo otra vez." };
  return { ok: true };
}

/** Guarda la nueva contraseña con el token del enlace de recuperación. */
export async function nuevaContrasena(token: string, contrasena: string): Promise<ResultadoServicio> {
  if (contrasena.length < 8) return { ok: false, error: "La contraseña debe tener al menos 8 caracteres." };
  const res = await llamarAcceso("/api/acceso/nueva-contrasena", { token, contrasena });
  if (!res) return { ok: false, error: SIN_CONEXION };
  if (res.estado === 401) return { ok: false, error: "Este enlace ya caducó. Pide uno nuevo." };
  if (res.estado === 422) return { ok: false, error: "La contraseña es demasiado débil. Usa letras y números." };
  if (res.estado !== 200) return { ok: false, error: "No pudimos cambiar la contraseña. Inténtalo otra vez." };
  return { ok: true };
}

/** Correo de la sesión activa, para mostrarlo en Perfil al propio dueño. null si no hay sesión o no aplica. */
export async function correoDeSesion(): Promise<string | null> {
  try {
    const res = await fetch("/api/acceso/sesion", { cache: "no-store" });
    if (!res.ok) return null;
    const datos = (await res.json().catch(() => null)) as { correo?: unknown } | null;
    return typeof datos?.correo === "string" ? datos.correo : null;
  } catch {
    return null;
  }
}

/** Cierra la sesión del servidor. Nunca falla de forma visible: la pantalla sigue funcionando. */
export async function cerrarSesion(): Promise<void> {
  try {
    await fetch("/api/acceso", { method: "DELETE", cache: "no-store" });
  } catch {
    // Sin red no hay cookie que borrar desde aquí; se ignora.
  }
}

/** true si el acceso real con Supabase está activo. Si no se puede saber, se asume que sí (la demo se oculta). */
export async function accesoRealConfigurado(): Promise<boolean> {
  try {
    const res = await fetch("/api/acceso", { cache: "no-store" });
    if (!res.ok) return true;
    const datos = (await res.json().catch(() => null)) as { configurado?: unknown } | null;
    return typeof datos?.configurado === "boolean" ? datos.configurado : true;
  } catch {
    return true;
  }
}
