import { describe, expect, it } from "vitest";
import { crearMascota } from "../mascota";
import { CLAVE_ALMACEN, CLAVE_RESPALDO_PREVIO, cargarEstado, leerRespaldoPrevio, type AlmacenLike } from "./almacen";
import { migrarEstado } from "./migraciones";
import { esUuid } from "./uuid";

const HOY = "2026-10-10";

function memoria(inicial: Record<string, string> = {}): AlmacenLike & { datos: Record<string, string> } {
  const datos = { ...inicial };
  return {
    datos,
    getItem: (k) => datos[k] ?? null,
    setItem: (k, v) => {
      datos[k] = v;
    },
    removeItem: (k) => {
      delete datos[k];
    },
  };
}

function textoV1(): string {
  const r = crearMascota(
    { nombre: "Nala", especie: "gato", personaje: "persa", nacimiento: "2023-05-01", nacimientoAproximado: false, raza: "", pais: "CO", prioridad: "vacuna" },
    { id: "nala-antigua", hoy: HOY },
  );
  if (!r.ok) throw new Error("fixture inválido");
  return JSON.stringify({
    version: 1,
    mascotas: [r.mascota],
    registros: [],
    cuidados: [],
    mascotaActivaId: "nala-antigua",
    accesoSimulado: true,
    plan: "gratis",
    pruebaIniciadaEn: null,
  });
}

describe("copia previa a la migración v2", () => {
  it("guarda el texto original exacto antes de migrar", () => {
    const original = textoV1();
    const almacen = memoria({ [CLAVE_ALMACEN]: original });
    const r = cargarEstado(almacen);
    expect(r.resultado).toBe("ok");
    expect(almacen.datos[CLAVE_RESPALDO_PREVIO]).toBe(original);
    expect(leerRespaldoPrevio(almacen)).toBe(original);
  });

  it("migra a UUID al cargar", () => {
    const almacen = memoria({ [CLAVE_ALMACEN]: textoV1() });
    const r = cargarEstado(almacen);
    expect(esUuid(r.estado.mascotas[0].id)).toBe(true);
    expect(r.estado.mascotaActivaId).toBe(r.estado.mascotas[0].id);
  });

  it("no sobrescribe la copia en cargas posteriores", () => {
    const original = textoV1();
    const almacen = memoria({ [CLAVE_ALMACEN]: original });
    cargarEstado(almacen);
    // Simula que el almacén aún tiene los datos viejos (por ejemplo, una carga repetida antes de guardar).
    almacen.datos[CLAVE_ALMACEN] = original;
    cargarEstado(almacen);
    expect(almacen.datos[CLAVE_RESPALDO_PREVIO]).toBe(original);
  });

  it("datos ya en v2 no generan copia previa", () => {
    const migrado = migrarEstado(JSON.parse(textoV1()));
    if (!migrado.ok) throw new Error("fixture inválido");
    const almacen = memoria({ [CLAVE_ALMACEN]: JSON.stringify(migrado.estado) });
    cargarEstado(almacen);
    expect(almacen.datos[CLAVE_RESPALDO_PREVIO]).toBeUndefined();
  });

  it("datos ilegibles no crean la copia previa (lo cubre la copia de corruptos)", () => {
    const almacen = memoria({ [CLAVE_ALMACEN]: "{no es json" });
    cargarEstado(almacen);
    expect(almacen.datos[CLAVE_RESPALDO_PREVIO]).toBeUndefined();
  });

  it("recuperación: restaurar la copia y volver a migrar da el mismo resultado", () => {
    const original = textoV1();
    const almacen = memoria({ [CLAVE_ALMACEN]: original });
    const primera = cargarEstado(almacen);

    // Restauración manual: se vuelve al texto guardado en la copia y se carga de nuevo.
    const restaurado = leerRespaldoPrevio(almacen);
    expect(restaurado).toBe(original);
    const otra = memoria({ [CLAVE_ALMACEN]: restaurado ?? "" });
    const segunda = cargarEstado(otra);
    expect(segunda.estado.mascotas.map((m) => m.nombre)).toEqual(primera.estado.mascotas.map((m) => m.nombre));
    expect(segunda.estado.mascotas[0].id).not.toBe("nala-antigua");
  });

  it("sin copia previa devuelve null", () => {
    expect(leerRespaldoPrevio(memoria())).toBeNull();
  });
});
