import { describe, expect, it } from "vitest";
import { crearMascota, type Mascota } from "../mascota";
import { crearRegistro, type Registro } from "../registros";
import { estadoVacio, type EstadoApp } from "./estado";
import { migrarEstado } from "./migraciones";
import { sinDatosDeDemo } from "./selectores";

const HOY = "2026-12-02";

function mascota(id: string, origen: "usuario" | "demo"): Mascota {
  const r = crearMascota(
    { nombre: id, especie: "gato", personaje: "europeo", nacimiento: "2024-01-01", nacimientoAproximado: false, raza: "", pais: "MX", prioridad: "peso", origen },
    { id, hoy: HOY },
  );
  if (!r.ok) throw new Error("mascota inválida");
  return r.mascota;
}

function registro(id: string, mascotaId: string, origen: "usuario" | "demo", tipo: "vacuna" | "peso" = "vacuna"): Registro {
  const datos = tipo === "vacuna" ? { mascotaId, tipo, fecha: HOY, nombre: "Séxtuple" } : { mascotaId, tipo, fecha: HOY, kg: 4 };
  const r = crearRegistro({ ...datos, origen }, { id, hoy: HOY });
  if (!r.ok) throw new Error("registro inválido");
  return r.registro;
}

describe("sinDatosDeDemo", () => {
  it("quita los datos de demostración y conserva los reales de cada mascota", () => {
    const e: EstadoApp = {
      ...estadoVacio(),
      mascotas: [mascota("real-a", "usuario"), mascota("demo-milo", "demo"), mascota("real-b", "usuario")],
      registros: [registro("r1", "real-a", "usuario"), registro("r2", "demo-milo", "demo"), registro("r3", "real-b", "usuario", "peso")],
      mascotaActivaId: "demo-milo",
    };
    const r = sinDatosDeDemo(e);
    expect(r.mascotas.map((m) => m.id)).toEqual(["real-a", "real-b"]);
    expect(r.registros.map((x) => x.id)).toEqual(["r1", "r3"]);
    expect(r.mascotaActivaId).toBe("real-a");
  });

  it("no borra ningún registro real de una mascota al quitar los de demostración", () => {
    const e: EstadoApp = {
      ...estadoVacio(),
      mascotas: [mascota("real-a", "usuario")],
      registros: [registro("r1", "real-a", "usuario"), registro("r2", "real-a", "usuario", "peso")],
      mascotaActivaId: "real-a",
    };
    expect(sinDatosDeDemo(e).registros).toHaveLength(2);
  });
});

describe("compatibilidad con datos anteriores", () => {
  it("un registro guardado sin campo origen se carga como dato real", () => {
    const viejo = {
      version: 1,
      mascotas: [{ ...mascota("real-a", "usuario"), origen: undefined }],
      registros: [{ id: "antiguo", mascotaId: "real-a", tipo: "vacuna", fecha: HOY, nombre: "Vieja" }],
      cuidados: [],
      mascotaActivaId: "real-a",
      accesoSimulado: false,
      plan: "gratis",
      pruebaIniciadaEn: null,
    };
    const r = migrarEstado(viejo);
    expect(r.ok).toBe(true);
    if (r.ok) {
      // Desde la v2 los ids son UUID: el id cambia, pero el origen y la referencia a la mascota se conservan.
      const [registro] = r.estado.registros;
      expect(registro.origen).toBe("usuario");
      expect(registro.id).not.toBe("antiguo");
      expect(registro.mascotaId).toBe(r.estado.mascotas[0].id);
      expect(sinDatosDeDemo(r.estado).registros).toHaveLength(1);
    }
  });
});
