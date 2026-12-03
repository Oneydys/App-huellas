import { describe, expect, it, vi } from "vitest";
import { crearAlmacenDemo } from "./almacen-demo";
import { crearRegistro } from "../registros";

const HOY = "2026-11-29";

describe("crearAlmacenDemo", () => {
  it("arranca con mascotas de demostración y acceso simulado", () => {
    const almacen = crearAlmacenDemo(HOY);
    const estado = almacen.obtener();
    expect(estado.mascotas.length).toBeGreaterThan(0);
    expect(estado.accesoSimulado).toBe(true);
  });

  it("acepta cambiar de mascota", () => {
    const almacen = crearAlmacenDemo(HOY);
    const otra = almacen.obtener().mascotas[1];
    almacen.despachar({ tipo: "mascota/activar", id: otra.id });
    expect(almacen.obtener().mascotaActivaId).toBe(otra.id);
  });

  it("ignora cualquier otra acción (solo lectura)", () => {
    const almacen = crearAlmacenDemo(HOY);
    const antes = almacen.obtener();
    almacen.despachar({ tipo: "estado/reiniciar" });
    expect(almacen.obtener()).toBe(antes);
    expect(almacen.obtener().mascotas.length).toBe(antes.mascotas.length);
  });

  it("no escribe en localStorage", () => {
    const escrituras = vi.fn();
    vi.stubGlobal("localStorage", { setItem: escrituras, getItem: vi.fn(), removeItem: vi.fn() });
    const almacen = crearAlmacenDemo(HOY);
    almacen.despachar({ tipo: "mascota/activar", id: almacen.obtener().mascotas[0].id });
    expect(escrituras).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("avisa a los oyentes solo cuando cambia algo", () => {
    const almacen = crearAlmacenDemo(HOY);
    const fn = vi.fn();
    const quitar = almacen.suscribir(fn);
    almacen.despachar({ tipo: "estado/reiniciar" });
    expect(fn).not.toHaveBeenCalled();
    almacen.despachar({ tipo: "mascota/activar", id: almacen.obtener().mascotas[1].id });
    expect(fn).toHaveBeenCalledTimes(1);
    quitar();
  });

  it("permite editar a Milo y Toby, solo en memoria", () => {
    const almacen = crearAlmacenDemo(HOY);
    const milo = almacen.obtener().mascotas.find((m) => m.origen === "demo")!;
    almacen.despachar({ tipo: "mascota/editar", id: milo.id, cambios: { nombre: "Milo editado" } });
    expect(almacen.obtener().mascotas.find((m) => m.id === milo.id)?.nombre).toBe("Milo editado");
  });

  it("no edita mascotas que no son de demostración", () => {
    const almacen = crearAlmacenDemo(HOY);
    almacen.despachar({ tipo: "mascota/editar", id: "mascota-real-inventada", cambios: { nombre: "Otro" } });
    expect(almacen.obtener().mascotas.some((m) => m.nombre === "Otro")).toBe(false);
  });

  it("al registrar un dato propio, oculta todos los ejemplos de esa mascota pero no los borra", () => {
    const almacen = crearAlmacenDemo(HOY);
    const milo = almacen.obtener().mascotas.find((m) => m.nombre === "Milo")!;
    const ejemplosMilo = almacen.obtener().registros.filter((r) => r.origen === "demo" && r.mascotaId === milo.id).length;
    expect(ejemplosMilo).toBeGreaterThan(1);
    const propio = crearRegistro({ mascotaId: milo.id, tipo: "peso", fecha: HOY, kg: 4.2 }, { id: "r-propio-1", hoy: HOY });
    if (!propio.ok) throw new Error("registro inválido");
    almacen.despachar({ tipo: "registro/agregar", registro: propio.registro });

    const visibles = almacen.obtener().registros.filter((r) => r.mascotaId === milo.id);
    expect(visibles.map((r) => r.id)).toEqual(["r-propio-1"]);
    const completo = almacen.obtenerCompleto().registros.filter((r) => r.origen === "demo" && r.mascotaId === milo.id);
    expect(completo).toHaveLength(ejemplosMilo);
  });

  it("no oculta los ejemplos de la otra mascota", () => {
    const almacen = crearAlmacenDemo(HOY);
    const [milo, toby] = [almacen.obtener().mascotas.find((m) => m.nombre === "Milo")!, almacen.obtener().mascotas.find((m) => m.nombre === "Toby")!];
    const ejemplosToby = almacen.obtener().registros.filter((r) => r.origen === "demo" && r.mascotaId === toby.id).length;
    const propio = crearRegistro({ mascotaId: milo.id, tipo: "peso", fecha: HOY, kg: 4.2 }, { id: "r-propio-2", hoy: HOY });
    if (!propio.ok) throw new Error("registro inválido");
    almacen.despachar({ tipo: "registro/agregar", registro: propio.registro });
    expect(almacen.obtener().registros.filter((r) => r.mascotaId === toby.id)).toHaveLength(ejemplosToby);
  });

  it("corregir un ejemplo visible conserva su origen demo", () => {
    const almacen = crearAlmacenDemo(HOY);
    const ejemplo = almacen.obtener().registros.find((r) => r.origen === "demo" && r.tipo === "vacuna")!;
    almacen.despachar({ tipo: "registro/editar", registro: { ...ejemplo, origen: "usuario", nombre: "Corregida" } as typeof ejemplo });
    const despues = almacen.obtener().registros.find((r) => r.id === ejemplo.id);
    expect(despues?.origen).toBe("demo");
    expect(despues && "nombre" in despues ? despues.nombre : undefined).toBe("Corregida");
  });
});
