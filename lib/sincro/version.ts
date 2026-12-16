/**
 * Control de versiones del lado del servidor. El cliente solo envía la versión que tenía al editar
 * (`versionBase`); nunca decide la versión nueva ni la fecha de actualización.
 */

export const LOTE_MAXIMO = 100;

export interface FilaServidor {
  version: number;
  eliminadaEn: string | null;
}

export interface CambioCliente {
  /** Versión que el cliente tenía al editar. null solo para una fila nueva. */
  versionBase: number | null;
  /** true = borrado lógico. Un borrado no se puede deshacer desde la sincronización. */
  eliminar: boolean;
}

export type ResultadoCambio =
  | { ok: true; version: number; actualizadaEn: string; eliminadaEn: string | null }
  | { ok: false; motivo: "conflicto" | "eliminada" };

/**
 * Calcula el resultado de aplicar un cambio sobre la fila actual del servidor (null = no existe).
 * - Fila nueva: versión 1 si no hay base.
 * - La versión base debe coincidir con la del servidor; si no, hay conflicto y gana el servidor.
 * - Una fila eliminada no vuelve a la vida: el cambio se rechaza y el borrado se conserva.
 */
export function aplicarCambio(
  existente: FilaServidor | null,
  cambio: CambioCliente,
  ahora: string,
): ResultadoCambio {
  if (existente === null) {
    if (cambio.versionBase !== null) return { ok: false, motivo: "conflicto" };
    return {
      ok: true,
      version: 1,
      actualizadaEn: ahora,
      eliminadaEn: cambio.eliminar ? ahora : null,
    };
  }
  if (existente.eliminadaEn !== null) return { ok: false, motivo: "eliminada" };
  if (cambio.versionBase !== existente.version) return { ok: false, motivo: "conflicto" };
  return {
    ok: true,
    version: existente.version + 1,
    actualizadaEn: ahora,
    eliminadaEn: cambio.eliminar ? ahora : null,
  };
}

/** Un lote de sincronización no puede tener más de LOTE_MAXIMO elementos. */
export function loteValido(cantidad: number): boolean {
  return Number.isInteger(cantidad) && cantidad >= 0 && cantidad <= LOTE_MAXIMO;
}
