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
  // `actual` guarda todo, incluidos los ejemplos ocultos. Lo que ven las pantallas es `vista`.
  let actual: EstadoApp = { ...reducir(estadoVacio(), { tipo: "demo/cargar", demo: crearDemo(hoy) }), accesoSimulado: true };
  // Mascotas en las que el tutor ya registró un dato propio: sus ejemplos dejan de mostrarse (no se borran).
  const ocultos = new Set<string>();
  const calcularVista = (): EstadoApp => {
    if (ocultos.size === 0) return actual;
    const oculto = (origen: string, mascotaId: string) => origen === "demo" && ocultos.has(mascotaId);
    return {
      ...actual,
      registros: actual.registros.filter((r) => !oculto(r.origen, r.mascotaId)),
      cuidados: actual.cuidados.filter((c) => !oculto(c.origen, c.mascotaId)),
    };
  };
  let vista: EstadoApp = calcularVista();
  const oyentes = new Set<() => void>();
  return {
    obtener: (): EstadoApp => vista,
    /** Todos los datos de demostración, también los ocultos. Solo para pruebas y diagnóstico. */
    obtenerCompleto: (): EstadoApp => actual,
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
      // Al registrar un dato propio, se ocultan todos los ejemplos de esa mascota. Los de la otra mascota no cambian.
      if (accion.tipo === "registro/agregar" && accion.registro.origen === "usuario") {
        ocultos.add(accion.registro.mascotaId);
      }
      actual = siguiente;
      vista = calcularVista();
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
