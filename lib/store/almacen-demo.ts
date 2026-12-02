import { reducir, type Accion } from "./reductor";
import { estadoVacio, type EstadoApp } from "./estado";
import { crearDemo } from "../demo";
import type { FechaISO } from "../fechas";

/** Acciones que la demostración acepta. Editar y registrar solo afectan a Milo y Toby, y solo viven en memoria. */
const PERMITIDAS = new Set<Accion["tipo"]>(["mascota/activar", "mascota/editar", "registro/agregar", "registro/editar", "registro/eliminar"]);

function esDeDemo(estado: EstadoApp, accion: Accion): boolean {
  if (accion.tipo === "mascota/editar") return estado.mascotas.some((m) => m.id === accion.id && m.origen === "demo");
  if (accion.tipo === "registro/agregar" || accion.tipo === "registro/editar") {
    return estado.mascotas.some((m) => m.id === accion.registro.mascotaId && m.origen === "demo");
  }
  if (accion.tipo === "registro/eliminar") {
    const registro = estado.registros.find((r) => r.id === accion.id);
    return registro !== undefined && estado.mascotas.some((m) => m.id === registro.mascotaId && m.origen === "demo");
  }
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
      let siguiente = reducir(actual, accion);
      // Al registrar un dato real de un tipo, se quitan solo los ejemplos de ese mismo tipo y de esa mascota.
      // El resto de los ejemplos y los datos de la otra mascota no se tocan.
      if (accion.tipo === "registro/agregar" && accion.registro.origen === "usuario") {
        const { mascotaId, tipo } = accion.registro;
        siguiente = {
          ...siguiente,
          registros: siguiente.registros.filter((r) => !(r.origen === "demo" && r.mascotaId === mascotaId && r.tipo === tipo)),
        };
      }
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
