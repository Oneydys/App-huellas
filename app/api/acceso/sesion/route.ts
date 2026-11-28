import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_SESION } from "@/lib/backend/acceso";
import { leerSupabaseAuth } from "@/lib/backend/config";
import { consultarUsuarioSupabase } from "@/lib/backend/supabase";

// Consulta de sesión: nunca se guarda en caché.
export const dynamic = "force-dynamic";

const SIN_CACHE = { "Cache-Control": "no-store" };

/**
 * Correo de la sesión activa, solo para mostrarlo en Perfil al propio dueño de la sesión.
 * Lee la cookie httpOnly en el servidor. Nunca devuelve el token ni claves.
 */
export async function GET() {
  const config = leerSupabaseAuth();
  if (!config) {
    return NextResponse.json({ configurado: false }, { headers: SIN_CACHE });
  }

  const token = (await cookies()).get(COOKIE_SESION)?.value;
  if (!token) {
    return NextResponse.json({ error: "sin-sesion" }, { status: 401, headers: SIN_CACHE });
  }

  try {
    const usuario = await consultarUsuarioSupabase(config, token);
    if (!usuario) {
      return NextResponse.json({ error: "sin-sesion" }, { status: 401, headers: SIN_CACHE });
    }
    return NextResponse.json({ configurado: true, correo: usuario.correo }, { headers: SIN_CACHE });
  } catch {
    return NextResponse.json({ error: "servicio" }, { status: 502, headers: SIN_CACHE });
  }
}
