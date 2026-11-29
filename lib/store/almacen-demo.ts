import { reducir, type Accion } from "./reductor";
import { estadoVacio, type EstadoApp } from "./estado";
import { crearDemo } from "../demo";
import type { FechaISO } from "../fechas";

/** Acciones que la demostración sí acepta: solo cambiar de mascota para ver a Milo o a Toby. */
const PERMITIDAS = new Set<Accion["tipo"]>(["mascota/activar"]);

/**
 * Almacén en memoria para la demostración. Es de solo lectura: no toca el navegador ni Supabase,
 * y cualquier acción que no sea cambiar de mascota se ignora. Vive solo mientras está abierta la ruta.
 */
export function crearAlmacenDemo(hoy: FechaISO) {
  let actual: EstadoApp = { ...reducir(estadoVacio(), { tipo: "demo/cargar", demo: crearDemo(hoy) }), accesoSimulado: true };
  const oyentes = new Set<() => void>();
  return {
    obtener: (): EstadoApp => actual,
    suscribir: (fn: () => void): (() => void) => {
      oyentes.add(fn);
      return () => {
        oyentes.delete(fn);
      };
    },
    despachar: (accion: Accion): void => {
      if (!PERMITIDAS.has(accion.tipo)) return;
      const siguiente = reducir(actual, accion);
      if (siguiente === actual) return;
      actual = siguiente;
      oyentes.forEach((fn) => fn());
    },
  };
}

export type AlmacenDemo = ReturnType<typeof crearAlmacenDemo>;
