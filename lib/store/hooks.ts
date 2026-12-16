"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useAlmacenInyectado } from "./contexto";
import { hoyISO, type FechaISO } from "../fechas";
import { mascotaActiva } from "./selectores";
import { despachar, ESTADO_SERVIDOR, obtenerEstado, suscribir } from "./store";
import type { EstadoApp } from "./estado";
import { sinDatosDeDemo } from "./selectores";
import type { Mascota } from "../mascota";
import type { Accion } from "./reductor";
import { generarUuid } from "./uuid";

const sinSuscripcion = () => () => {};

export interface Peluvet {
  estado: EstadoApp;
  /** Falso durante el render del servidor y la hidratación: muestra esqueletos, no datos. */
  listo: boolean;
  /** Fecha de hoy ("" mientras `listo` sea falso). */
  hoy: FechaISO;
  mascota: Mascota | undefined;
  despachar: (accion: Accion) => void;
}

export function useHuellas(): Peluvet {
  const inyectado = useAlmacenInyectado();
  const estadoGuardado = useSyncExternalStore(
    inyectado ? inyectado.suscribir : suscribir,
    inyectado ? inyectado.obtener : obtenerEstado,
    () => ESTADO_SERVIDOR,
  );
  // En la cuenta real no se muestran datos de demostración; la demostración conserva los suyos.
  const estado = useMemo(() => (inyectado ? estadoGuardado : sinDatosDeDemo(estadoGuardado)), [inyectado, estadoGuardado]);
  const listo = useSyncExternalStore(sinSuscripcion, () => true, () => false);
  const hoy = listo ? hoyISO() : "";
  const accion = useCallback((a: Accion) => (inyectado ? inyectado.despachar(a) : despachar(a)), [inyectado]);
  return { estado, listo, hoy, mascota: mascotaActiva(estado), despachar: accion };
}

/**
 * Id nuevo para datos reales: UUID completo (122 bits de azar). El código del carnet sale de este id, así que no debe ser corto.
 * La sincronización lo guarda en una columna uuid. El prefijo se conserva en la firma por compatibilidad con los llamadores.
 */
export function nuevoId(prefijo: string): string {
  void prefijo;
  return generarUuid();
}
