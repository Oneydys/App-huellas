import { limiteDeMascotas, PLANTILLA } from "../plantilla";
import { diasEntre, type FechaISO } from "../fechas";
import type { Mascota } from "../mascota";
import type { EstadoApp, Plan } from "./estado";

export function mascotaActiva(estado: EstadoApp): Mascota | undefined {
  return estado.mascotas.find((m) => m.id === estado.mascotaActivaId) ?? estado.mascotas[0];
}

export function hayDatosDemo(estado: EstadoApp): boolean {
  return estado.mascotas.some((m) => m.origen === "demo");
}

/** Mascotas propias (las de demostración no cuentan contra el límite del plan). */
export function mascotasPropias(estado: EstadoApp): Mascota[] {
  return estado.mascotas.filter((m) => m.origen === "usuario");
}

/**
 * Plan que aplica hoy. La prueba simulada vence a los `diasPrueba` días y vuelve al plan gratis:
 * sus datos se conservan, solo cambia el límite de mascotas propias.
 */
export function planVigente(estado: EstadoApp, hoy: FechaISO): Plan {
  if (estado.plan !== "prueba-simulada") return "gratis";
  if (!estado.pruebaIniciadaEn) return "prueba-simulada";
  return diasEntre(estado.pruebaIniciadaEn, hoy) < PLANTILLA.precios.diasPrueba ? "prueba-simulada" : "gratis";
}

export function puedeAgregarMascota(estado: EstadoApp, hoy: FechaISO): boolean {
  return mascotasPropias(estado).length < limiteDeMascotas(planVigente(estado, hoy));
}

/**
 * Cuenta real: quita las mascotas, registros y cuidados de demostración (origen "demo").
 * Los datos reales se devuelven tal cual, aunque no tengan el campo origen (versiones anteriores).
 */
export function sinDatosDeDemo(estado: EstadoApp): EstadoApp {
  const mascotas = estado.mascotas.filter((m) => m.origen !== "demo");
  const ids = new Set(mascotas.map((m) => m.id));
  const activaValida = estado.mascotaActivaId && ids.has(estado.mascotaActivaId);
  return {
    ...estado,
    mascotas,
    registros: estado.registros.filter((r) => r.origen !== "demo" && ids.has(r.mascotaId)),
    cuidados: estado.cuidados.filter((c) => c.origen !== "demo" && ids.has(c.mascotaId)),
    mascotaActivaId: activaValida ? estado.mascotaActivaId : (mascotas[0]?.id ?? null),
  };
}
