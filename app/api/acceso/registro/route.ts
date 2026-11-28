import { NextResponse } from "next/server";
import { z } from "zod";
import { leerSupabaseAuth, leerUrlPublica } from "@/lib/backend/config";
import { peticionPermitida } from "@/lib/backend/peticion";
import { registrarseSupabase } from "@/lib/backend/sesion";

// Alta de cuenta: nunca se guarda en caché.
export const dynamic = "force-dynamic";

const SIN_CACHE = { "Cache-Control": "no-store" };

const cuerpoSchema = z.object({
  correo: z.string().trim().min(1).max(254).email(),
  contrasena: z.string().min(8).max(200),
});

/**
 * Crea la cuenta con correo y contraseña. Supabase envía el correo de confirmación
 * y, al confirmarlo, vuelve a /acceso/confirmado. Nunca registra la contraseña ni el correo.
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

  const base = leerUrlPublica();
  if (!base) {
    return NextResponse.json({ error: "no-configurado" }, { status: 503, headers: SIN_CACHE });
  }
  const urlConfirmacion = `${base}/acceso/confirmado`;
  const r = await registrarseSupabase(config, datos.data.correo, datos.data.contrasena, urlConfirmacion);
  if (!r.ok) {
    const estado = r.motivo === "limite" ? 429 : r.motivo === "servicio" ? 502 : 422;
    return NextResponse.json({ error: r.motivo }, { status: estado, headers: SIN_CACHE });
  }
  return NextResponse.json({ ok: true, confirmacionPendiente: r.confirmacionPendiente }, { headers: SIN_CACHE });
}
