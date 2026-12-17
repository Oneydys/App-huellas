import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { IDS_PERSONAJE } from "../personajes";
import { TIPOS_REGISTRO } from "../registros";

/**
 * Pruebas estáticas de las migraciones SQL. No se conectan a Supabase: leen los archivos.
 * Comprueban lo que la revisión humana ya aprobó: no volver a conceder permisos revocados,
 * no crear triggers y no tocar las migraciones ya aplicadas.
 */

const DIR = fileURLToPath(new URL("../../supabase/migrations/", import.meta.url));
const leer = (nombre: string) => readFileSync(`${DIR}${nombre}`, "utf8");
const sha256 = (texto: string) => createHash("sha256").update(texto).digest("hex");

const m0003 = leer("0003_sincronizacion.sql");
const sinComentarios = m0003
  .split("\n")
  .map((l) => l.replace(/--.*$/, ""))
  .join("\n")
  .toLowerCase();

describe("migraciones ya aplicadas: no cambian", () => {
  it("0001 conserva su huella aprobada", () => {
    expect(sha256(leer("0001_nucleo.sql"))).toBe("5e411e5245586c735319bad712f1f18179c3f631b00403c12e4b18bf2c6d3c0a");
  });

  it("0002 conserva su huella aprobada", () => {
    expect(sha256(leer("0002_acceso_gratis.sql"))).toBe("5c655899f311cbefc0d7b1d2010ddbb13a7fb3e15f2450ce08414d281897ce56");
  });
});

describe("0003: IDS_PERSONAJE coincide con la restricción SQL", () => {
  it("la lista de personajes del CHECK es exactamente IDS_PERSONAJE", () => {
    const coincidencia = sinComentarios.match(/personaje in \(([^)]*)\)/);
    expect(coincidencia).not.toBeNull();
    const enSql = (coincidencia?.[1] ?? "")
      .split(",")
      .map((s) => s.trim().replace(/'/g, ""))
      .sort();
    expect(enSql).toEqual([...IDS_PERSONAJE].sort());
  });
});

describe("0003: registros.tipo acepta exactamente los tipos de la aplicación", () => {
  it("el CHECK de registros.tipo coincide con TIPOS_REGISTRO", () => {
    const coincidencia = sinComentarios.match(/tipo text not null check \(tipo in \(([^)]*)\)\)/);
    expect(coincidencia).not.toBeNull();
    const enSql = (coincidencia?.[1] ?? "")
      .split(",")
      .map((s) => s.trim().replace(/'/g, ""))
      .sort();
    expect(enSql).toEqual([...TIPOS_REGISTRO].sort());
  });
});

describe("0003: permisos que no deben cambiar", () => {
  it("no vuelve a conceder TRUNCATE, REFERENCES ni TRIGGER", () => {
    expect(sinComentarios).not.toMatch(/grant[^;]*\b(truncate|references|trigger)\b/);
  });

  it("no concede DELETE a nadie", () => {
    expect(sinComentarios).not.toMatch(/grant[^;]*\bdelete\b/);
  });

  it("revoca DELETE de mascotas a authenticated", () => {
    expect(sinComentarios).toMatch(/revoke insert, update, delete on public\.mascotas from authenticated/);
  });

  it("no toca crear_acceso_gratis ni sus permisos", () => {
    expect(sinComentarios).not.toContain("crear_acceso_gratis");
  });

  it("no crea ni reemplaza triggers", () => {
    expect(sinComentarios).not.toMatch(/create (or replace )?trigger/);
  });

  it("no concede nada a anon", () => {
    expect(sinComentarios).not.toMatch(/grant[^;]*\bto\s+[^;]*\banon\b/);
    expect(sinComentarios).not.toMatch(/grant (select|insert|update)[^;]*\bon\b[^;]*\banon\b/);
  });

  it("la función de borrado es security definer, filtra por auth.uid() y solo la ejecuta authenticated", () => {
    expect(sinComentarios).toContain("security definer");
    expect(sinComentarios).not.toContain("security invoker");
    expect(sinComentarios).toMatch(/if v_usuario is null then/);
    expect(sinComentarios).toMatch(/revoke all on function public\.marcar_mascota_eliminada\(uuid\) from public, anon/);
    expect(sinComentarios).toMatch(/grant execute on function public\.marcar_mascota_eliminada\(uuid\) to authenticated/);
  });
});

describe("0003: authenticated solo lee; ninguna escritura directa", () => {
  it("no concede INSERT, UPDATE ni DELETE de tabla a authenticated en mascotas, registros ni cuidados", () => {
    expect(sinComentarios).not.toMatch(/grant[^;]*\b(insert|update|delete)\b[^;]*\bon\b[^;]*\b(mascotas|registros|cuidados)\b[^;]*\bto\b[^;]*\bauthenticated\b/);
  });

  it("no concede INSERT ni UPDATE por columna a authenticated", () => {
    expect(sinComentarios).not.toMatch(/grant (insert|update) \([^)]*\) on public\.\w+ to authenticated/);
  });

  it("retira INSERT, UPDATE y DELETE de tabla a authenticated en mascotas", () => {
    expect(sinComentarios).toMatch(/revoke insert, update, delete on public\.mascotas from authenticated/);
  });

  it("retira por columna los INSERT y UPDATE de mascotas", () => {
    expect(sinComentarios).toMatch(/revoke insert \(id, user_id, nombre/);
    expect(sinComentarios).toMatch(/revoke update \(nombre, especie/);
  });

  it("registros y cuidados: sin privilegios de escritura para authenticated", () => {
    expect(sinComentarios).toMatch(/revoke all on public\.registros from anon, authenticated/);
    expect(sinComentarios).toMatch(/revoke all on public\.cuidados from anon, authenticated/);
    expect(sinComentarios).toMatch(/grant select on public\.registros to authenticated/);
    expect(sinComentarios).toMatch(/grant select on public\.cuidados to authenticated/);
  });

  it("no crea políticas de INSERT, UPDATE ni DELETE", () => {
    expect(sinComentarios).not.toMatch(/create policy \w+ on public\.\w+\s+for (insert|update|delete|all)/);
  });

  it("las políticas de lectura son exclusivamente SELECT y filtran por auth.uid()", () => {
    const politicas = [...sinComentarios.matchAll(/create policy \w+ on public\.\w+\s+for (\w+)/g)].map((m) => m[1]);
    expect(politicas.sort()).toEqual(["select", "select", "select"]);
    expect(sinComentarios).toMatch(/create policy mascotas_leer on public\.mascotas\s+for select to authenticated\s+using \(auth\.uid\(\) = user_id\)/);
  });

  it("la mascotas_propias de tipo ALL se elimina", () => {
    expect(sinComentarios).toMatch(/drop policy if exists mascotas_propias on public\.mascotas/);
  });

  it("el cambio de dueño (user_id) nunca es escribible por authenticated", () => {
    expect(sinComentarios).not.toMatch(/grant (insert|update)[^;]*user_id[^;]*to authenticated/);
  });

  it("la única función de escritura es marcar_mascota_eliminada", () => {
    const funciones = [...sinComentarios.matchAll(/create or replace function public\.(\w+)/g)].map((m) => m[1]);
    expect(funciones).toEqual(["marcar_mascota_eliminada"]);
  });
});

describe("0003: marcar_mascota_eliminada es la excepción autorizada", () => {
  it("es SECURITY DEFINER, toma el usuario de auth.uid() y tiene search_path fijado con pg_temp", () => {
    expect(sinComentarios).toContain("security definer");
    expect(sinComentarios).not.toContain("security invoker");
    expect(sinComentarios).toMatch(/set search_path = public, pg_temp/);
    expect(sinComentarios).toMatch(/v_usuario uuid := auth\.uid\(\)/);
    expect(sinComentarios).toMatch(/if v_usuario is null then/);
  });

  it("cada UPDATE filtra por el usuario de la sesión", () => {
    const updates = [...sinComentarios.matchAll(/update public\.\w+[\s\S]*?;/g)].map((m) => m[0]);
    expect(updates).toHaveLength(3);
    for (const u of updates) expect(u).toContain("v_usuario");
  });

  it("EXECUTE: revocado a public, anon y service_role, concedido solo a authenticated", () => {
    expect(sinComentarios).toMatch(/revoke all on function public\.marcar_mascota_eliminada\(uuid\) from public, anon, service_role/);
    expect(sinComentarios).toMatch(/grant execute on function public\.marcar_mascota_eliminada\(uuid\) to authenticated/);
    expect(sinComentarios).not.toMatch(/grant[^;]*marcar_mascota_eliminada[^;]*to[^;]*service_role/);
  });
});

describe("0003: integridad", () => {
  it("registros y cuidados tienen RLS y referencian mascota y usuario a la vez", () => {
    expect(sinComentarios).toMatch(/alter table public\.registros enable row level security/);
    expect(sinComentarios).toMatch(/alter table public\.cuidados enable row level security/);
    expect(sinComentarios).toMatch(/foreign key \(mascota_id, user_id\) references public\.mascotas \(id, user_id\)/g);
  });

  it("no hay ninguna sentencia de borrado físico de datos", () => {
    // TRUNCATE aparece solo dentro de un REVOKE (mínimo privilegio para service_role), nunca como sentencia.
    const sinRevokes = sinComentarios.replace(/revoke[^;]*;/g, "");
    expect(sinRevokes).not.toMatch(/\bdelete from\b/);
    expect(sinRevokes).not.toMatch(/\btruncate\b/);
    expect(sinRevokes).not.toMatch(/\bdrop table\b/);
    expect(sinRevokes).not.toMatch(/\bdrop column\b/);
  });

  it("los JSONB tienen tamaño y tipo acotados", () => {
    expect(sinComentarios).toMatch(/jsonb_typeof\(datos\) = 'object' and pg_column_size\(datos\) <= 8192/g);
  });
});

describe("0003: transacción y service_role con mínimo privilegio", () => {
  it("toda la migración va entre begin y commit, y commit es la última sentencia", () => {
    const sentencias = sinComentarios.split(";").map((s) => s.trim()).filter(Boolean);
    expect(sentencias[0]).toBe("begin");
    expect(sentencias[sentencias.length - 1]).toBe("commit");
  });

  it("service_role pierde DELETE, TRUNCATE, REFERENCES y TRIGGER sobre mascotas", () => {
    expect(sinComentarios).toMatch(/revoke delete, truncate, references, trigger on public\.mascotas from service_role/);
  });

  it("registros y cuidados: service_role solo puede SELECT e INSERT", () => {
    expect(sinComentarios).toMatch(/revoke all on public\.registros, public\.cuidados from service_role/);
    expect(sinComentarios).toMatch(/grant select, insert on public\.registros, public\.cuidados to service_role/);
  });

  it("ninguna concesión a service_role incluye UPDATE, DELETE, TRUNCATE, REFERENCES ni TRIGGER", () => {
    const concesiones = [...sinComentarios.matchAll(/grant[^;]*to service_role/g)].map((m) => m[0]);
    for (const c of concesiones) expect(c).not.toMatch(/\b(update|delete|truncate|references|trigger)\b/);
  });
});

describe("0004: retirar EXECUTE de crear_acceso_gratis", () => {
  const m0004 = leer("0004_permisos_acceso_gratis.sql");
  const sin0004 = m0004
    .split("\n")
    .map((l) => l.replace(/--.*$/, ""))
    .join("\n")
    .toLowerCase();

  it("revoca EXECUTE a public, anon y authenticated, y solo eso", () => {
    expect(sin0004).toMatch(/revoke execute on function public\.crear_acceso_gratis\(\) from public, anon, authenticated;/);
    expect(sin0004).not.toMatch(/\bgrant\b/);
  });

  it("no crea, reemplaza ni borra triggers, tablas ni funciones", () => {
    expect(sin0004).not.toMatch(/\b(create|drop|alter)\b/);
  });

  it("va entre begin y commit", () => {
    const sentencias = sin0004.split(";").map((s) => s.trim()).filter(Boolean);
    expect(sentencias[0]).toBe("begin");
    expect(sentencias[sentencias.length - 1]).toBe("commit");
  });

  it("la migración nueva no modifica 0001 ni 0002 (sus huellas se comprueban arriba)", () => {
    expect(m0004).not.toContain("0001_nucleo");
    expect(sha256(leer("0002_acceso_gratis.sql"))).toBe("5c655899f311cbefc0d7b1d2010ddbb13a7fb3e15f2450ce08414d281897ce56");
  });
});

const sinComentariosDe = (texto: string) =>
  texto
    .split("\n")
    .map((l) => l.replace(/--.*$/, ""))
    .join("\n")
    .toLowerCase()
    .replace(/\s+/g, " ");

describe("0005: privilegios por defecto mínimos para objetos nuevos de public", () => {
  const m0005 = sinComentariosDe(leer("0005_privilegios_por_defecto.sql"));

  it("revoca los defaults de TABLAS a PUBLIC, anon, authenticated y service_role, creados por postgres", () => {
    expect(m0005).toMatch(/alter default privileges for role postgres in schema public revoke all on tables from public, anon, authenticated, service_role;/);
  });

  it("revoca los defaults de SECUENCIAS a PUBLIC, anon, authenticated y service_role, creados por postgres", () => {
    expect(m0005).toMatch(/alter default privileges for role postgres in schema public revoke all on sequences from public, anon, authenticated, service_role;/);
  });

  it("solo contiene esas dos sentencias de defaults (no toca funciones ni supabase_admin)", () => {
    const defaults = [...m0005.matchAll(/alter default privileges[^;]*;/g)].map((m) => m[0]);
    expect(defaults).toHaveLength(2);
    expect(m0005).not.toMatch(/on functions/);
    expect(m0005).not.toContain("supabase_admin");
  });

  it("no concede ningún privilegio ni crea, reemplaza o borra objetos", () => {
    expect(m0005).not.toMatch(/\bgrant\b/);
    expect(m0005).not.toMatch(/\b(create|drop|alter table|alter function|alter schema)\b/);
  });

  it("va entre begin y commit", () => {
    const sentencias = m0005.split(";").map((s) => s.trim()).filter(Boolean);
    expect(sentencias[0]).toBe("begin");
    expect(sentencias[sentencias.length - 1]).toBe("commit");
  });

  it("es posterior a 0004 y no modifica 0001-0004 (sus huellas se comprueban arriba)", () => {
    const nombres = readdirSync(DIR).filter((n) => /^\d{4}_.*\.sql$/.test(n)).sort();
    expect(nombres.indexOf("0005_privilegios_por_defecto.sql")).toBe(nombres.length - 1);
    expect(nombres.indexOf("0004_permisos_acceso_gratis.sql")).toBe(nombres.length - 2);
  });
});

describe("todas las migraciones: funciones de public sin EXECUTE para PUBLIC ni anon", () => {
  const nombres = readdirSync(DIR).filter((n) => /^\d{4}_.*\.sql$/.test(n)).sort();
  const textos = nombres.map((n) => sinComentariosDe(leer(n)));
  const todo = textos.join("\n");

  it("cada función creada en public tiene una revocación explícita de PUBLIC y anon", () => {
    const funciones = [...todo.matchAll(/create (?:or replace )?function public\.(\w+)\(/g)].map((m) => m[1]);
    expect(funciones.length).toBeGreaterThan(0);
    for (const f of new Set(funciones)) {
      const revocacion = new RegExp(`revoke (?:all|execute) on function public\\.${f}\\([^)]*\\) from [^;]*\\bpublic\\b[^;]*\\banon\\b`);
      expect(todo, `falta revocar ${f} a PUBLIC y anon`).toMatch(revocacion);
    }
  });

  it("ninguna migración concede EXECUTE de una función de public a anon", () => {
    for (const t of textos) {
      expect(t).not.toMatch(/grant (?:all|execute) on function public\.\w+\([^)]*\) to [^;]*\banon\b/);
    }
  });
});
