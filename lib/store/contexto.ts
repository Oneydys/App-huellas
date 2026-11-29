"use client";

import { createContext, useContext } from "react";
import type { EstadoApp } from "./estado";
import type { Accion } from "./reductor";

/** Fuente de datos inyectada (por ejemplo, la demostración). Sin proveedor, las pantallas usan el almacén real. */
export interface AlmacenInyectado {
  obtener: () => EstadoApp;
  suscribir: (fn: () => void) => () => void;
  despachar: (accion: Accion) => void;
}

export const ContextoAlmacen = createContext<AlmacenInyectado | null>(null);

export function useAlmacenInyectado(): AlmacenInyectado | null {
  return useContext(ContextoAlmacen);
}
