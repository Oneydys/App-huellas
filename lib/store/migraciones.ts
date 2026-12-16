import { estadoSchema, estadoVacio, VERSION_ESTADO, type EstadoApp } from "./estado";
import { esUuid, generarUuid } from "./uuid";

type Crudo = Record<string, unknown>;
type Generador = () => string;

/**
 * Cada migración lleva el estado de la versión N a la N+1. Al cambiar la forma de los datos:
 * sube VERSION_ESTADO, agrega aquí la migración y una prueba. Nunca edites una anterior.
 */
const MIGRACIONES: Record<number, (estado: Crudo, generar: Generador) => Crudo> = {
  // v0 → v1: formato sin versión; completa los campos que faltaban.
  0: (e) => ({
    ...estadoVacio(),
    ...e,
    version: 1,
    mascotas: Array.isArray(e.mascotas) ? e.mascotas : [],
    registros: Array.isArray(e.registros) ? e.registros : [],
    cuidados: Array.isArray(e.cuidados) ? e.cuidados : [],
  }),
  // v1 → v2: los ids de datos reales pasan a UUID. Los de demostración no cambian.
  1: (e, generar) => ({ ...remapearIds(e, generar), version: 2 }),
};

export type ResultadoMigracion = { ok: true; estado: EstadoApp } | { ok: false; motivo: string };

/** Versiones anteriores no guardaban el origen: un registro sin origen es un dato real del usuario. */
function completarOrigen(estado: Crudo): Crudo {
  const poner = (lista: unknown) =>
    Array.isArray(lista) ? lista.map((x) => (typeof x === "object" && x !== null && (x as Crudo).origen === undefined ? { ...x, origen: "usuario" } : x)) : lista;
  return { ...estado, mascotas: poner(estado.mascotas), registros: poner(estado.registros), cuidados: poner(estado.cuidados) };
}

/** Los datos de demostración se reconocen por origen o por prefijo, y nunca se renombran. */
function esDemo(x: Crudo): boolean {
  return x.origen === "demo" || (typeof x.id === "string" && x.id.startsWith("demo-"));
}

function remapearLista(lista: unknown, mapa: Map<string, string>, generar: Generador): unknown {
  if (!Array.isArray(lista)) return lista;
  return lista.map((x) => {
    if (typeof x !== "object" || x === null) return x;
    const fila = x as Crudo;
    const nueva: Crudo = { ...fila };
    if (typeof fila.mascotaId === "string" && mapa.has(fila.mascotaId)) nueva.mascotaId = mapa.get(fila.mascotaId);
    // Ningún otro registro referencia el id de un registro o cuidado: basta con cambiar el propio.
    if (!esDemo(fila) && typeof fila.id === "string" && !esUuid(fila.id)) nueva.id = generar();
    return nueva;
  });
}

/**
 * Cambia a UUID los ids de mascotas, registros y cuidados que no lo son, y actualiza sus referencias.
 * Es idempotente: si todos los ids ya son UUID (o son demo), la salida es igual a la entrada.
 */
export function remapearIds(estado: Crudo, generar: Generador = generarUuid): Crudo {
  const mapaMascotas = new Map<string, string>();
  const mascotas = Array.isArray(estado.mascotas) ? estado.mascotas : [];
  const mascotasNuevas = mascotas.map((x) => {
    if (typeof x !== "object" || x === null) return x;
    const m = x as Crudo;
    if (esDemo(m) || typeof m.id !== "string" || esUuid(m.id)) return m;
    const id = generar();
    mapaMascotas.set(m.id, id);
    return { ...m, id };
  });

  const registros = remapearLista(estado.registros, mapaMascotas, generar);
  const cuidados = remapearLista(estado.cuidados, mapaMascotas, generar);

  const activa = typeof estado.mascotaActivaId === "string" && mapaMascotas.has(estado.mascotaActivaId)
    ? mapaMascotas.get(estado.mascotaActivaId)
    : estado.mascotaActivaId;

  return { ...estado, mascotas: mascotasNuevas, registros, cuidados, mascotaActivaId: activa };
}

export function migrarEstado(crudo: unknown, generar: Generador = generarUuid): ResultadoMigracion {
  if (typeof crudo !== "object" || crudo === null || Array.isArray(crudo)) {
    return { ok: false, motivo: "Los datos guardados no tienen el formato esperado." };
  }
  let actual = crudo as Crudo;
  let version = typeof actual.version === "number" ? actual.version : 0;
  if (version > VERSION_ESTADO) {
    return { ok: false, motivo: "Los datos vienen de una versión más nueva de la app." };
  }
  while (version < VERSION_ESTADO) {
    const paso = MIGRACIONES[version];
    if (!paso) return { ok: false, motivo: `No hay migración desde la versión ${version}.` };
    actual = paso(actual, generar);
    version += 1;
  }
  const r = estadoSchema.safeParse(completarOrigen(actual));
  if (!r.success) {
    return { ok: false, motivo: "Algunos datos guardados no son válidos." };
  }
  return { ok: true, estado: r.data };
}
