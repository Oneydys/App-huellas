import { describe, expect, it } from "vitest";
import { crearMascota } from "../mascota";
import { crearRegistro } from "../registros";
import { crearCuidado } from "../cuidados";
import { crearDemo } from "../demo";
import { VERSION_ESTADO } from "./estado";
import { migrarEstado, remapearIds } from "./migraciones";
import { esUuid } from "./uuid";

const HOY = "2026-10-10";
const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

/** Generador determinista para probar: produce UUID válidos en orden. */
function generadorFijo(): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  };
}

function mascotaV1(id: string) {
  const r = crearMascota(
    { nombre: "Luna", especie: "gato", personaje: "europeo", nacimiento: "2024-01-01", nacimientoAproximado: false, raza: "", pais: "CO", prioridad: "vacuna" },
    { id, hoy: HOY },
  );
  if (!r.ok) throw new Error("fixture inválido");
  return r.mascota;
}

function registroV1(id: string, mascotaId: string) {
  const r = crearRegistro({ mascotaId, tipo: "peso", fecha: HOY, kg: 5 }, { id, hoy: HOY });
  if (!r.ok) throw new Error("fixture inválido");
  return r.registro;
}

function cuidadoV1(id: string, mascotaId: string) {
  const r = crearCuidado({ mascotaId, categoria: "vacuna", titulo: "Refuerzo", fecha: HOY }, { id, hoy: HOY });
  if (!r.ok) throw new Error("fixture inválido");
  return r.cuidado;
}

function estadoV1(extra: Record<string, unknown> = {}) {
  return {
    version: 1,
    mascotas: [mascotaV1("m1")],
    registros: [registroV1("r1", "m1")],
    cuidados: [cuidadoV1("c1", "m1")],
    mascotaActivaId: "m1",
    accesoSimulado: true,
    plan: "gratis",
    pruebaIniciadaEn: null,
    ...extra,
  };
}

describe("migración v1 → v2: ids UUID", () => {
  it("la versión actual es 2", () => {
    expect(VERSION_ESTADO).toBe(2);
  });

  it("cambia a UUID los ids de mascotas, registros y cuidados, y sus referencias", () => {
    const r = migrarEstado(estadoV1(), generadorFijo());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const m = r.estado.mascotas[0];
    expect(esUuid(m.id)).toBe(true);
    expect(r.estado.registros[0].mascotaId).toBe(m.id);
    expect(r.estado.cuidados[0].mascotaId).toBe(m.id);
    expect(r.estado.mascotaActivaId).toBe(m.id);
    expect(esUuid(r.estado.registros[0].id)).toBe(true);
    expect(esUuid(r.estado.cuidados[0].id)).toBe(true);
  });

  it("no deja ids repetidos tras el cambio", () => {
    const r = remapearIds(estadoV1({ mascotas: [mascotaV1("m1"), mascotaV1("m2")], registros: [registroV1("r1", "m1"), registroV1("r2", "m2")] }) as Record<string, unknown>, generadorFijo());
    const ids = [...(r.mascotas as { id: string }[]), ...(r.registros as { id: string }[])].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("es idempotente: aplicarla a datos ya migrados no cambia nada", () => {
    const primera = migrarEstado(estadoV1(), generadorFijo());
    expect(primera.ok).toBe(true);
    if (!primera.ok) return;
    const segunda = remapearIds(primera.estado as unknown as Record<string, unknown>, generadorFijo());
    expect(segunda).toEqual(primera.estado);
  });

  it("los ids que ya son UUID no se tocan", () => {
    const estado = estadoV1({
      mascotas: [mascotaV1(UUID_A)],
      registros: [registroV1(UUID_B, UUID_A)],
      cuidados: [],
      mascotaActivaId: UUID_A,
    });
    const r = migrarEstado(estado, generadorFijo());
    expect(r.ok && r.estado.mascotas[0].id).toBe(UUID_A);
    expect(r.ok && r.estado.registros[0].id).toBe(UUID_B);
    expect(r.ok && r.estado.registros[0].mascotaId).toBe(UUID_A);
  });

  it("los datos de demostración conservan su id y sus referencias", () => {
    const demo = crearDemo(HOY);
    const estado = { ...estadoV1(), mascotas: demo.mascotas, registros: demo.registros, cuidados: demo.cuidados, mascotaActivaId: demo.mascotas[0].id };
    const r = migrarEstado(estado, generadorFijo());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.estado.mascotas.map((m) => m.id)).toEqual(demo.mascotas.map((m) => m.id));
    expect(r.estado.registros.map((x) => x.id)).toEqual(demo.registros.map((x) => x.id));
    expect(r.estado.mascotaActivaId).toBe(demo.mascotas[0].id);
  });

  it("un id de demostración con prefijo demo- se respeta aunque no traiga origen", () => {
    const sinOrigen = { ...mascotaV1("demo-luna"), origen: undefined };
    const r = remapearIds({ mascotas: [sinOrigen], registros: [], cuidados: [], mascotaActivaId: "demo-luna" }, generadorFijo());
    expect((r.mascotas as { id: string }[])[0].id).toBe("demo-luna");
  });

  it("no cambia el resto de los datos", () => {
    const r = migrarEstado(estadoV1(), generadorFijo());
    expect(r.ok && r.estado.mascotas[0].nombre).toBe("Luna");
    expect(r.ok && r.estado.registros[0].tipo).toBe("peso");
    expect(r.ok && r.estado.plan).toBe("gratis");
  });

  it("rechaza datos de una versión futura", () => {
    expect(migrarEstado({ ...estadoV1(), version: 99 }).ok).toBe(false);
  });
});
