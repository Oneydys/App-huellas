import { NextResponse } from "next/server";
import { z } from "zod";
import { leerSupabaseAuth } from "@/lib/backend/config";
import { peticionPermitida } from "@/lib/backend/peticion";
import { cambiarContrasenaSupabase } from "@/lib/backend/sesion";

// Cambio de contraseña: nunca se guarda en caché.
export const dynamic = "force-dynamic";

const SIN_CACHE = { "Cache-Control": "no-store" };

const cuerpoSchema = z.object({
  token: z.string().min(1).max(4096),
  contrasena: z.string().min(8).max(200),
});

/**
 * Cambia la contraseña con el token del enlace de recuperación.
 * El token viaja solo en el cuerpo de esta petición; nunca se registra.
 */
export async function POST(request: Request) {
  if (!peticionPermitida(request, { exigirJson: true })) {
    return NextResponse.json({ error: "origen" }, { status: 403, headers: SIN_CACHE });
  }

  const config = leerSupabaseAuth();
  if (!config) {
    return NextResponse.json({ error: "no-configurado" }, { status: 503, headers: SIN_CACHE });
  }

  const datos = cuerpoSchema.safeParse(await request.json().catch(() => null));
  if (!datos.success) {
    return NextResponse.json({ error: "datos" }, { status: 400, headers: SIN_CACHE });
  }

  const r = await cambiarContrasenaSupabase(config, datos.data.token, datos.data.contrasena);
  if (!r.ok) {
    const estado = r.motivo === "enlace-caducado" ? 401 : r.motivo === "contrasena-debil" ? 422 : 502;
    return NextResponse.json({ error: r.motivo }, { status: estado, headers: SIN_CACHE });
  }
  return NextResponse.json({ ok: true }, { headers: SIN_CACHE });
}
