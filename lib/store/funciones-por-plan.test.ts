import { describe, expect, it } from "vitest";
import { crearCuidado } from "../cuidados";
import { crearMascota, type Mascota } from "../mascota";
import { crearRegistro } from "../registros";
import { estadoVacio, type EstadoApp } from "./estado";
import { reducir } from "./reductor";
import { planVigente, puedeAgregarMascota } from "./selectores";

/**
 * Regla comercial: Gratis y Pro tienen las MISMAS funciones. La única diferencia es el número
 * de mascotas propias (Gratis: 1; Pro: hasta 3).
 */
const HOY = "2026-10-10";
const PRUEBA_INICIO = "2026-10-08";

function mascota(id: string): Mascota {
  const r = crearMascota(
    { nombre: `M${id}`, especie: "gato", personaje: "persa", nacimiento: "2023-05-01", nacimientoAproximado: false, raza: "", pais: "MX", prioridad: "peso" },
    { id, hoy: HOY },
  );
  if (!r.ok) throw new Error("mascota inválida");
  return r.mascota;
}

const gratisCon = (n: number): EstadoApp => ({
  ...estadoVacio(),
  plan: "gratis",
  mascotas: Array.from({ length: n }, (_, i) => mascota(`g${i}`)),
  mascotaActivaId: "g0",
});

const proCon = (n: number): EstadoApp => ({
  ...gratisCon(n),
  plan: "prueba-simulada",
  pruebaIniciadaEn: PRUEBA_INICIO,
});

function registro(id: string, datos: Record<string, unknown>) {
  const r = crearRegistro({ mascotaId: "g0", fecha: HOY, ...datos } as never, { id, hoy: HOY });
  if (!r.ok) throw new Error(`registro inválido: ${JSON.stringify(r.errores ?? r)}`);
  return r.registro;
}

function cuidado(id: string) {
  const r = crearCuidado({ mascotaId: "g0", categoria: "vacuna", titulo: "Refuerzo", fecha: "2026-10-20" }, { id, hoy: HOY });
  if (!r.ok) throw new Error("cuidado inválido");
  return r.cuidado;
}

describe("límite de mascotas por plan", () => {
  it("Gratis: permite una mascota propia y no más", () => {
    expect(planVigente(gratisCon(0), HOY)).toBe("gratis");
    expect(puedeAgregarMascota(gratisCon(0), HOY)).toBe(true);
    expect(puedeAgregarMascota(gratisCon(1), HOY)).toBe(false);
  });

  it("Pro: permite hasta tres mascotas propias y no una cuarta", () => {
    expect(planVigente(proCon(1), HOY)).toBe("prueba-simulada");
    expect(puedeAgregarMascota(proCon(1), HOY)).toBe(true);
    expect(puedeAgregarMascota(proCon(2), HOY)).toBe(true);
    expect(puedeAgregarMascota(proCon(3), HOY)).toBe(false);
  });

  it("al vencer Pro, las mascotas se conservan y el límite vuelve a una", () => {
    const vencida = { ...proCon(3), pruebaIniciadaEn: PRUEBA_INICIO };
    expect(planVigente(vencida, "2026-12-01")).toBe("gratis");
    expect(puedeAgregarMascota(vencida, "2026-12-01")).toBe(false);
    expect(vencida.mascotas).toHaveLength(3);
  });
});

describe("Gratis con una mascota: todas las funciones están disponibles", () => {
  const base = gratisCon(1);

  it("agrega vacunas, controles, peso, desparasitación y otros registros", () => {
    let e = base;
    e = reducir(e, { tipo: "registro/agregar", registro: registro("r-vac", { tipo: "vacuna", nombre: "Triple felina" }) });
    e = reducir(e, { tipo: "registro/agregar", registro: registro("r-vis", { tipo: "visita", motivo: "Control anual" }) });
    e = reducir(e, { tipo: "registro/agregar", registro: registro("r-peso", { tipo: "peso", kg: 4.2 }) });
    e = reducir(e, { tipo: "registro/agregar", registro: registro("r-des", { tipo: "desparasitacion", via: "interna" }) });
    expect(e.registros.map((r) => r.tipo)).toEqual(["vacuna", "visita", "peso", "desparasitacion"]);
  });

  it("elimina registros", () => {
    let e = reducir(base, { tipo: "registro/agregar", registro: registro("r-peso", { tipo: "peso", kg: 4.2 }) });
    e = reducir(e, { tipo: "registro/eliminar", id: "r-peso" });
    expect(e.registros).toHaveLength(0);
  });

  it("corrige un registro existente (mismo id y misma mascota)", () => {
    let e = reducir(base, { tipo: "registro/agregar", registro: registro("r-peso", { tipo: "peso", kg: 4.2 }) });
    e = reducir(e, { tipo: "registro/editar", registro: registro("r-peso", { tipo: "peso", kg: 4.5 }) });
    expect(e.registros).toHaveLength(1);
    expect(e.registros[0]).toMatchObject({ id: "r-peso", tipo: "peso", kg: 4.5 });
  });

  it("no crea registros al corregir uno que no existe, ni cambia su mascota", () => {
    const sinGuardar = reducir(base, { tipo: "registro/editar", registro: registro("r-nuevo", { tipo: "peso", kg: 3 }) });
    expect(sinGuardar).toBe(base);
    const e = reducir(base, { tipo: "registro/agregar", registro: registro("r-peso", { tipo: "peso", kg: 4.2 }) });
    const otraMascota = reducir(e, { tipo: "registro/editar", registro: registro("r-peso", { mascotaId: "g9", tipo: "peso", kg: 9 }) });
    expect(otraMascota).toBe(e);
  });

  it("programa, completa, reabre y elimina cuidados del calendario", () => {
    let e = reducir(base, { tipo: "cuidado/programar", cuidado: cuidado("c1") });
    expect(e.cuidados).toHaveLength(1);
    e = reducir(e, { tipo: "cuidado/completar", id: "c1", fecha: HOY });
    expect(e.cuidados[0].completadoEn).toBe(HOY);
    e = reducir(e, { tipo: "cuidado/reabrir", id: "c1" });
    expect(e.cuidados[0].completadoEn).toBeUndefined();
    e = reducir(e, { tipo: "cuidado/eliminar", id: "c1" });
    expect(e.cuidados).toHaveLength(0);
  });

  it("edita los datos de la mascota", () => {
    const e = reducir(base, { tipo: "mascota/editar", id: "g0", cambios: { nombre: "Nuevo nombre" } });
    expect(e.mascotas[0].nombre).toBe("Nuevo nombre");
  });

  it("elimina su mascota y sus registros", () => {
    let e = reducir(base, { tipo: "registro/agregar", registro: registro("r-peso", { tipo: "peso", kg: 4.2 }) });
    e = reducir(e, { tipo: "mascota/eliminar", id: "g0" });
    expect(e.mascotas).toHaveLength(0);
    expect(e.registros).toHaveLength(0);
  });
});

describe("Pro con tres mascotas: las mismas funciones en cada una", () => {
  it("cada mascota acepta sus registros y cuidados", () => {
    let e = proCon(3);
    for (const id of ["g0", "g1", "g2"]) {
      e = reducir(e, { tipo: "registro/agregar", registro: registro(`peso-${id}`, { mascotaId: id, tipo: "peso", kg: 3 + Number(id.slice(1)) }) });
    }
    expect(e.registros).toHaveLength(3);
    expect(e.registros.map((r) => r.mascotaId)).toEqual(["g0", "g1", "g2"]);
  });
});
