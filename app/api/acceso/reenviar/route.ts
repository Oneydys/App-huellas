import { NextResponse } from "next/server";
import { z } from "zod";
import { leerSupabaseAuth, leerUrlPublica } from "@/lib/backend/config";
import { peticionPermitida } from "@/lib/backend/peticion";
import { reenviarConfirmacionSupabase } from "@/lib/backend/sesion";

// Reenvío del correo de confirmación: nunca se guarda en caché.
export const dynamic = "force-dynamic";

const SIN_CACHE = { "Cache-Control": "no-store" };

const cuerpoSchema = z.object({ correo: z.string().trim().min(1).max(254).email() });

/** Vuelve a enviar el correo de confirmación. Responde igual exista o no el correo. */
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
  const r = await reenviarConfirmacionSupabase(config, datos.data.correo, urlConfirmacion);
  if (!r.ok) {
    return NextResponse.json({ error: r.motivo }, { status: r.motivo === "limite" ? 429 : 502, headers: SIN_CACHE });
  }
  return NextResponse.json({ ok: true }, { headers: SIN_CACHE });
}
