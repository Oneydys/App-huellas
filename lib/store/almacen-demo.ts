import { reducir, type Accion } from "./reductor";
import { estadoVacio, type EstadoApp } from "./estado";
import { crearDemo } from "../demo";
import type { FechaISO } from "../fechas";

/** Acciones que la demostración acepta. Editar y registrar solo afectan a Milo y Toby, y solo viven en memoria. */
const PERMITIDAS = new Set<Accion["tipo"]>(["mascota/activar", "mascota/editar", "registro/agregar"]);

function esDeDemo(estado: EstadoApp, accion: Accion): boolean {
  if (accion.tipo === "mascota/editar") return estado.mascotas.some((m) => m.id === accion.id && m.origen === "demo");
  if (accion.tipo === "registro/agregar") return estado.mascotas.some((m) => m.id === accion.registro.mascotaId && m.origen === "demo");
  return true;
}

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
      if (!esDeDemo(actual, accion)) return;
      const siguiente = reducir(actual, accion);
      if (siguiente === actual) return;
      actual = siguiente;
      oyentes.forEach((fn) => fn());
    },
  };
}

export type AlmacenDemo = ReturnType<typeof crearAlmacenDemo>;

/** Un único almacén de demostración por sesión de página: se conserva al cambiar de pantalla y se pierde al recargar. */
let compartido: AlmacenDemo | null = null;
export function almacenDemoCompartido(hoy: FechaISO): AlmacenDemo {
  if (!compartido) compartido = crearAlmacenDemo(hoy);
  return compartido;
}
