import { describe, expect, it } from "vitest";
import type { PropuestaCuidado } from "./calendario-vivo";
import { datosDeHechoRapido } from "./hecho-rapido";
import { crearDemo } from "./demo";
import { crearRegistro, detalleRegistro, ETIQUETA_TIPO, tituloRegistro, type Registro } from "./registros";
import { construirResumen } from "./resumen";
import type { CuidadoProgramado } from "./cuidados";
import { estadoVacio } from "./store/estado";
import { reducir } from "./store/reductor";

const HOY = "2026-12-09";
const MASCOTA = "m1";

function propuesta(extra: Partial<PropuestaCuidado>): PropuestaCuidado {
  return {
    id: `${MASCOTA}:cuidado:c1`,
    mascotaId: MASCOTA,
    categoria: "otro",
    titulo: "Baño de Boby",
    detalle: "Con shampoo suave",
    fecha: HOY,
    diasRestantes: 0,
    estado: "hoy",
    tipoFecha: "programada",
    origen: "usuario",
    cuidadoId: "c1",
    orientativo: false,
    ...extra,
  };
}

function cuidadoDe(p: PropuestaCuidado): CuidadoProgramado {
  return {
    id: "c1",
    mascotaId: MASCOTA,
    categoria: p.categoria,
    titulo: p.titulo,
    fecha: p.fecha,
    nota: p.detalle || undefined,
    origen: "usuario",
  };
}

function estadoConMascota() {
  const mascota = { ...crearDemo(HOY).mascotas[0], id: MASCOTA };
  return { ...estadoVacio(), mascotas: [mascota] };
}

function registroHecho(p: PropuestaCuidado): Registro {
  const datos = datosDeHechoRapido(p, p.mascotaId, HOY);
  const r = crearRegistro(datos, { id: "r1", hoy: HOY });
  if (!r.ok) throw new Error(JSON.stringify(r.errores));
  return r.registro;
}

describe("Hecho hoy en Otros cuidados", () => {
  it("crea un registro de tipo cuidado con su título, fecha y nota, y nunca una observación", () => {
    const datos = datosDeHechoRapido(propuesta({}), MASCOTA, HOY);
    expect(datos).toEqual({ mascotaId: MASCOTA, fecha: HOY, tipo: "cuidado", titulo: "Baño de Boby", nota: "Con shampoo suave" });

    const r = registroHecho(propuesta({}));
    expect(r.tipo).toBe("cuidado");
    expect(r.tipo).not.toBe("observacion");
    expect(r.fecha).toBe(HOY);
    expect(r.nota).toBe("Con shampoo suave");
  });

  it("sin nota escrita, el registro no lleva una nota inventada", () => {
    const r = registroHecho(propuesta({ detalle: "" }));
    expect(r.tipo).toBe("cuidado");
    expect(r.nota).toBeUndefined();
  });

  it("en el historial muestra la etiqueta Otros cuidados, el título y la nota", () => {
    const r = registroHecho(propuesta({}));
    expect(ETIQUETA_TIPO[r.tipo]).toBe("Otros cuidados");
    expect(tituloRegistro(r)).toBe("Baño de Boby");
    expect(detalleRegistro(r)).toBe("Con shampoo suave");
  });

  it("aparece en el resumen veterinario con su título y su nota", () => {
    const demo = crearDemo(HOY);
    const mascota = { ...demo.mascotas[0], id: MASCOTA };
    const resumen = construirResumen(mascota, [registroHecho(propuesta({}))], HOY);
    const seccion = resumen.secciones.find((s) => s.titulo === "Otros cuidados");
    expect(seccion?.lineas.join(" | ")).toContain("Baño de Boby");
    expect(seccion?.lineas.join(" | ")).toContain("Con shampoo suave");
    expect(resumen.secciones.find((s) => s.titulo === "Observaciones")?.lineas).not.toContain("Baño de Boby");
  });

  it("marcar como hecho completa el cuidado y deja una sola entrada en el historial", () => {
    const p = propuesta({});
    let estado = estadoConMascota();
    estado = reducir(estado, { tipo: "cuidado/programar", cuidado: cuidadoDe(p) });
    estado = reducir(estado, { tipo: "cuidado/completar", id: "c1", fecha: HOY });
    estado = reducir(estado, { tipo: "registro/agregar", registro: registroHecho(p) });

    expect(estado.cuidados[0].completadoEn).toBe(HOY);
    expect(estado.registros).toHaveLength(1);
    expect(estado.registros[0].tipo).toBe("cuidado");
    expect(estado.registros.some((r) => r.tipo === "observacion")).toBe(false);
  });

  it("deshacer quita el registro y reabre el cuidado", () => {
    const p = propuesta({});
    const reg = registroHecho(p);
    let estado = estadoConMascota();
    estado = reducir(estado, { tipo: "cuidado/programar", cuidado: cuidadoDe(p) });
    estado = reducir(estado, { tipo: "cuidado/completar", id: "c1", fecha: HOY });
    estado = reducir(estado, { tipo: "registro/agregar", registro: reg });
    estado = reducir(estado, { tipo: "registro/eliminar", id: reg.id });
    estado = reducir(estado, { tipo: "cuidado/reabrir", id: "c1" });

    expect(estado.registros).toHaveLength(0);
    expect(estado.cuidados[0].completadoEn).toBeUndefined();
  });

  it("las demás categorías siguen igual", () => {
    expect(datosDeHechoRapido(propuesta({ categoria: "vacuna", titulo: "Triple felina" }), MASCOTA, HOY)).toMatchObject({
      tipo: "vacuna",
      nombre: "Triple felina",
    });
    expect(datosDeHechoRapido(propuesta({ categoria: "limpieza", titulo: "Limpieza dental" }), MASCOTA, HOY)).toMatchObject({
      tipo: "visita",
      motivo: "Limpieza dental",
    });
    expect(datosDeHechoRapido(propuesta({ categoria: "peso" }), MASCOTA, HOY)).toBeNull();
  });
});

describe("registro de tipo cuidado", () => {
  it("exige título y lo limita a 60 caracteres", () => {
    const sinTitulo = crearRegistro({ mascotaId: MASCOTA, tipo: "cuidado", fecha: HOY, titulo: "  " }, { id: "r2", hoy: HOY });
    expect(sinTitulo.ok).toBe(false);
    const largo = crearRegistro({ mascotaId: MASCOTA, tipo: "cuidado", fecha: HOY, titulo: "a".repeat(61) }, { id: "r3", hoy: HOY });
    expect(largo.ok).toBe(false);
  });

  it("no se puede registrar en una fecha futura", () => {
    const futuro = crearRegistro(
      { mascotaId: MASCOTA, tipo: "cuidado", fecha: "2026-12-10", titulo: "Baño" },
      { id: "r4", hoy: HOY },
    );
    expect(futuro.ok).toBe(false);
  });

  it("las observaciones existentes siguen igual", () => {
    const obs = crearRegistro({ mascotaId: MASCOTA, tipo: "observacion", fecha: HOY, texto: "Come bien" }, { id: "r5", hoy: HOY });
    expect(obs.ok && obs.registro.tipo).toBe("observacion");
  });
});
