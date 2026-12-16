import { describe, expect, it } from "vitest";
import { aplicarCambio, LOTE_MAXIMO, loteValido } from "./version";

const AHORA = "2026-12-16T10:00:00.000Z";

describe("aplicarCambio: versiones calculadas por el servidor", () => {
  it("una fila nueva empieza en versión 1", () => {
    const r = aplicarCambio(null, { versionBase: null, eliminar: false }, AHORA);
    expect(r).toEqual({ ok: true, version: 1, actualizadaEn: AHORA, eliminadaEn: null });
  });

  it("una fila nueva con versión base se rechaza como conflicto", () => {
    expect(aplicarCambio(null, { versionBase: 3, eliminar: false }, AHORA)).toEqual({ ok: false, motivo: "conflicto" });
  });

  it("una edición sube la versión del servidor en uno, aunque el cliente diga otra cosa", () => {
    // El cliente solo envía su versión base (4). No hay campo para fijar la versión nueva.
    const r = aplicarCambio({ version: 4, eliminadaEn: null }, { versionBase: 4, eliminar: false }, AHORA);
    expect(r).toEqual({ ok: true, version: 5, actualizadaEn: AHORA, eliminadaEn: null });
  });

  it("si la versión base no coincide, gana el servidor: conflicto", () => {
    expect(aplicarCambio({ version: 5, eliminadaEn: null }, { versionBase: 4, eliminar: false }, AHORA)).toEqual({
      ok: false,
      motivo: "conflicto",
    });
  });

  it("borrar sube la versión y marca la fecha en el servidor", () => {
    const r = aplicarCambio({ version: 2, eliminadaEn: null }, { versionBase: 2, eliminar: true }, AHORA);
    expect(r).toEqual({ ok: true, version: 3, actualizadaEn: AHORA, eliminadaEn: AHORA });
  });
});

describe("aplicarCambio: los borrados no reaparecen", () => {
  it("editar una fila eliminada se rechaza", () => {
    expect(aplicarCambio({ version: 3, eliminadaEn: AHORA }, { versionBase: 3, eliminar: false }, AHORA)).toEqual({
      ok: false,
      motivo: "eliminada",
    });
  });

  it("no se puede quitar el borrado desde la sincronización, aunque la versión coincida", () => {
    const r = aplicarCambio({ version: 3, eliminadaEn: AHORA }, { versionBase: 3, eliminar: false }, AHORA);
    expect(r.ok).toBe(false);
  });

  it("borrar dos veces no cambia una fila ya eliminada", () => {
    const r = aplicarCambio({ version: 3, eliminadaEn: AHORA }, { versionBase: 3, eliminar: true }, AHORA);
    expect(r.ok).toBe(false);
  });
});

describe("loteValido", () => {
  it("acepta de 0 a LOTE_MAXIMO elementos", () => {
    expect(loteValido(0)).toBe(true);
    expect(loteValido(LOTE_MAXIMO)).toBe(true);
  });

  it("rechaza más del máximo, negativos y no enteros", () => {
    expect(loteValido(LOTE_MAXIMO + 1)).toBe(false);
    expect(loteValido(-1)).toBe(false);
    expect(loteValido(1.5)).toBe(false);
  });
});
