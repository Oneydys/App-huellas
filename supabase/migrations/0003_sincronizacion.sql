-- Peluvet · Migración 0003: sincronización de mascotas, registros y cuidados.
-- BORRADOR: no aplicada. Se aplica solo tras revisión y autorización explícita en peluvet-desarrollo.
--
-- Arquitectura (ver supabase/ARQUITECTURA-SINCRONIZACION.md):
--   * authenticated LEE sus filas por RLS (SELECT). No INSERT, no UPDATE, no DELETE, ni de tabla ni por columna.
--   * Las escrituras de sincronización serán funciones SECURITY DEFINER que comprueban auth.uid() y la propiedad.
--     Esta migración solo incluye marcar_mascota_eliminada (borrado lógico en cascada, ya aprobado).
--   * service_role reduce sus privilegios sobre mascotas, registros y cuidados al mínimo que usan el servidor
--     y las pruebas de integración (sección 7). No toca compras ni accesos.
--
-- Reglas:
--   * No borra filas ni datos existentes. Solo añade columnas, restricciones, índices y tablas nuevas.
--   * No cambia 0001 ni 0002. No concede TRUNCATE, REFERENCES ni TRIGGER a nadie.
--   * No crea triggers. No modifica crear_acceso_gratis ni sus permisos (eso va en 0004).
--   * Borrado lógico: eliminada_en marca la fila; la eliminación física queda para una purga aparte.
--   * Transacción: toda la migración va entre BEGIN y COMMIT. Si una sentencia falla, no queda nada aplicado.
--     Con un ejecutor que ya abre transacción, BEGIN solo emite un aviso y COMMIT cierra esa misma transacción,
--     que es la última sentencia del archivo.

begin;

-- 1. Mascotas: campos nuevos de sincronización y del carnet.
alter table public.mascotas
  add column if not exists sexo text check (sexo in ('hembra', 'macho')),
  add column if not exists dije text check (dije is null or char_length(dije) <= 40),
  add column if not exists objetivo_minutos integer not null default 30 check (objetivo_minutos between 5 and 300),
  add column if not exists version integer not null default 1 check (version >= 1),
  add column if not exists actualizada_en timestamptz not null default now(),
  add column if not exists eliminada_en timestamptz;

-- Los personajes deben coincidir con IDS_PERSONAJE (lib/personajes.ts). Una prueba automática compara ambos.
alter table public.mascotas
  add constraint mascotas_personaje_valido
  check (personaje in ('europeo', 'persa', 'beagle', 'husky', 'toby'));

-- Necesario para que registros y cuidados referencien una mascota del mismo usuario.
alter table public.mascotas
  add constraint mascotas_id_user_unico unique (id, user_id);

-- 2. Mascotas: el cliente solo lee. Se retiran INSERT, UPDATE y DELETE, de tabla y por columna.
-- Se sustituye la política mascotas_propias (ALL) por una política exclusiva de SELECT.
revoke insert, update, delete on public.mascotas from authenticated;
-- TRUNCATE no pasa por RLS: sin esta revocación, authenticated podría vaciar mascotas.
-- En una base reconstruida desde las migraciones, las ACL por defecto de Supabase concederían estos privilegios.
-- anon no debe tener ningún privilegio sobre mascotas.
revoke truncate, references, trigger on public.mascotas from authenticated;
revoke all on public.mascotas from anon;
revoke insert (id, user_id, nombre, especie, raza, nacimiento, nacimiento_aproximado, personaje, sexo, dije, objetivo_minutos)
  on public.mascotas from authenticated;
revoke update (nombre, especie, raza, nacimiento, nacimiento_aproximado, personaje, sexo, dije, objetivo_minutos)
  on public.mascotas from authenticated;

drop policy if exists mascotas_propias on public.mascotas;

create policy mascotas_leer on public.mascotas
  for select to authenticated
  using (auth.uid() = user_id);

-- 3. Registros: peso, vacunas, actividad y demás, con los datos específicos en JSONB validado.
create table public.registros (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  mascota_id uuid not null,
  tipo text not null check (tipo in ('vacuna', 'desparasitacion', 'peso', 'visita', 'observacion', 'cuidado', 'medicamento', 'actividad')),
  fecha date not null,
  datos jsonb not null default '{}'::jsonb
    check (jsonb_typeof(datos) = 'object' and pg_column_size(datos) <= 8192),
  version integer not null default 1 check (version >= 1),
  actualizada_en timestamptz not null default now(),
  eliminada_en timestamptz,
  foreign key (mascota_id, user_id) references public.mascotas (id, user_id) on update restrict on delete cascade
);

create index registros_cursor on public.registros (user_id, actualizada_en, id);
create index registros_mascota on public.registros (mascota_id);

-- 4. Cuidados: recordatorios de la agenda, con datos en JSONB.
create table public.cuidados (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  mascota_id uuid not null,
  categoria text not null check (categoria in ('vacuna', 'desparasitacion', 'limpieza', 'peso', 'visita', 'medicamento', 'otro')),
  fecha date not null,
  datos jsonb not null default '{}'::jsonb
    check (jsonb_typeof(datos) = 'object' and pg_column_size(datos) <= 8192),
  version integer not null default 1 check (version >= 1),
  actualizada_en timestamptz not null default now(),
  eliminada_en timestamptz,
  foreign key (mascota_id, user_id) references public.mascotas (id, user_id) on update restrict on delete cascade
);

create index cuidados_cursor on public.cuidados (user_id, actualizada_en, id);
create index cuidados_mascota on public.cuidados (mascota_id);

-- 5. Registros y cuidados: el cliente solo lee. Sin INSERT, UPDATE ni DELETE, de tabla ni por columna.
alter table public.registros enable row level security;
alter table public.cuidados enable row level security;

revoke all on public.registros from anon, authenticated;
revoke all on public.cuidados from anon, authenticated;
grant select on public.registros to authenticated;
grant select on public.cuidados to authenticated;

create policy registros_leer on public.registros
  for select to authenticated
  using (auth.uid() = user_id);

create policy cuidados_leer on public.cuidados
  for select to authenticated
  using (auth.uid() = user_id);

-- 6. Borrado lógico de una mascota con sus registros y cuidados, en una sola transacción.
-- security definer: el cliente no puede escribir eliminada_en ni version, así que la función escribe
-- esos campos con los permisos de su dueño. Por eso:
--   * el usuario sale de auth.uid(), nunca de un parámetro de usuario;
--   * cada UPDATE filtra por ese usuario: es la única barrera de propiedad, porque el dueño de la función
--     no está sujeto a RLS;
--   * search_path fijado y nombres calificados, para que nadie pueda suplantar objetos;
--   * EXECUTE solo para authenticated.
create or replace function public.marcar_mascota_eliminada(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_usuario uuid := auth.uid();
begin
  if v_usuario is null then
    raise exception 'se requiere una sesión iniciada' using errcode = '42501';
  end if;

  update public.mascotas
     set eliminada_en = now(), actualizada_en = now(), version = version + 1
   where id = p_id and user_id = v_usuario and eliminada_en is null;
  if not found then
    raise exception 'mascota no encontrada o ya eliminada' using errcode = 'P0002';
  end if;

  update public.registros
     set eliminada_en = now(), actualizada_en = now(), version = version + 1
   where mascota_id = p_id and user_id = v_usuario and eliminada_en is null;

  update public.cuidados
     set eliminada_en = now(), actualizada_en = now(), version = version + 1
   where mascota_id = p_id and user_id = v_usuario and eliminada_en is null;
end;
$$;

revoke all on function public.marcar_mascota_eliminada(uuid) from public, anon, service_role;
grant execute on function public.marcar_mascota_eliminada(uuid) to authenticated;

-- 7. service_role: mínimo privilegio.
-- Las tablas nuevas reciben por defecto ALL para service_role. Aquí se reduce a lo que usan el servidor
-- y las pruebas de integración: leer (SELECT, también para RETURNING), insertar y, en mascotas, actualizar
-- version. Sin DELETE, TRUNCATE, REFERENCES ni TRIGGER. El borrado físico queda para una purga aparte.
revoke all on public.registros, public.cuidados from service_role;
grant select, insert on public.registros, public.cuidados to service_role;

revoke delete, truncate, references, trigger on public.mascotas from service_role;

commit;
