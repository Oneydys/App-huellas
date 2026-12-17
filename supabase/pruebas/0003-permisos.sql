-- Peluvet · Pruebas de permisos de la migración 0003.
-- SOLO para un PostgreSQL local desechable, con supabase/pruebas/entorno-local.sql ya cargado.
-- Todo el script corre dentro de una transacción que termina en ROLLBACK: no deja datos.
-- Uso:  psql -d peluvet_prueba -v ON_ERROR_STOP=1 -f supabase/pruebas/0003-permisos.sql
-- Termina con error si algún caso no cumple lo esperado.
--
-- Arquitectura probada: authenticated solo LEE por RLS. Toda escritura directa se rechaza (42501).
-- La única escritura autorizada es marcar_mascota_eliminada (SECURITY DEFINER).

\set ON_ERROR_STOP 1
\if :{?confirmar_entorno_local}
\else
  do $$ begin raise exception 'ABORTADO: solo en PostgreSQL local desechable, con entorno-local.sql (falta -v confirmar_entorno_local=1).'; end $$;
\endif
begin;

-- Dos cuentas de prueba y datos de A (creados como dueño de la base, sin RLS).
insert into auth.users (id) values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
insert into public.mascotas (id, user_id, nombre, especie, nacimiento, personaje)
  values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'Luna', 'gato', '2024-01-01', 'europeo');
insert into public.registros (id, user_id, mascota_id, tipo, fecha, datos)
  values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'peso', '2024-02-01', '{"kg": 4}');
insert into public.cuidados (id, user_id, mascota_id, categoria, fecha, datos)
  values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'vacuna', '2024-03-01', '{"titulo": "Refuerzo"}');

create temporary table resultados (caso text, esperado text, obtenido text, ok boolean) on commit drop;

-- Ejecuta una sentencia con un rol y una sesión concretos. Devuelve 'ok:<filas>' o 'error:<sqlstate>'.
create or replace function pg_temp.intento(p_rol text, p_usuario uuid, p_sql text) returns text
language plpgsql as $$
declare n integer;
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_usuario::text, ''), true);
  execute format('set local role %I', p_rol);
  begin
    execute p_sql;
    get diagnostics n = row_count;
    execute 'reset role';
    return 'ok:' || n;
  exception when others then
    execute 'reset role';
    return 'error:' || sqlstate;
  end;
end $$;

create or replace function pg_temp.caso(p_nombre text, p_esperado text, p_obtenido text) returns void
language plpgsql as $$
begin
  insert into resultados values (p_nombre, p_esperado, p_obtenido, p_esperado = p_obtenido);
end $$;

-- A = 1111...; B = 2222...; MA = mascota de A.

-- Lectura por RLS: cada cuenta ve solo lo suyo.
select pg_temp.caso('A lee su mascota', 'ok:1',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$select 1 from public.mascotas where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('B no lee la mascota de A', 'ok:0',
  pg_temp.intento('authenticated', '22222222-2222-4222-8222-222222222222', $q$select 1 from public.mascotas where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('B no lee los registros de A', 'ok:0',
  pg_temp.intento('authenticated', '22222222-2222-4222-8222-222222222222', $q$select 1 from public.registros where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$q$));

-- Escrituras directas: TODAS rechazadas para authenticated (mascotas, registros y cuidados).
select pg_temp.caso('A no puede crear una mascota', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$insert into public.mascotas (id, user_id, nombre, especie, nacimiento, personaje) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '11111111-1111-4111-8111-111111111111', 'Nala', 'gato', '2023-01-01', 'persa')$q$));
select pg_temp.caso('A no puede editar un dato normal de su mascota', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$update public.mascotas set nombre = 'Luna 2' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('A no puede subir version', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$update public.mascotas set version = 99 where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('A no puede tocar actualizada_en', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$update public.mascotas set actualizada_en = '2000-01-01' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('A no puede cambiar el dueño de su mascota', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$update public.mascotas set user_id = '22222222-2222-4222-8222-222222222222' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('A no puede crear una mascota ya eliminada', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$insert into public.mascotas (id, user_id, nombre, especie, nacimiento, personaje, eliminada_en) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', 'X', 'gato', '2024-01-01', 'europeo', now())$q$));
select pg_temp.caso('A no puede borrar físicamente una mascota', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$delete from public.mascotas where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('B no puede editar la mascota de A', 'error:42501',
  pg_temp.intento('authenticated', '22222222-2222-4222-8222-222222222222', $q$update public.mascotas set nombre = 'Robada' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('B no puede crear una mascota a nombre de A', 'error:42501',
  pg_temp.intento('authenticated', '22222222-2222-4222-8222-222222222222', $q$insert into public.mascotas (id, user_id, nombre, especie, nacimiento, personaje) values ('dddddddd-dddd-4ddd-8ddd-ddddddddddde', '11111111-1111-4111-8111-111111111111', 'Suplantada', 'gato', '2024-01-01', 'europeo')$q$));
select pg_temp.caso('A no puede editar datos de su registro', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$update public.registros set datos = '{"kg": 5}' where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$q$));
select pg_temp.caso('A no puede crear un registro', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$insert into public.registros (id, user_id, mascota_id, tipo, fecha, datos) values ('99999999-9999-4999-8999-999999999991', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'peso', '2024-02-02', '{"kg": 3}')$q$));
select pg_temp.caso('B no puede crear un registro para la mascota de A', 'error:42501',
  pg_temp.intento('authenticated', '22222222-2222-4222-8222-222222222222', $q$insert into public.registros (id, user_id, mascota_id, tipo, fecha, datos) values ('ffffffff-ffff-4fff-8fff-ffffffffffff', '22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'peso', '2024-02-02', '{"kg": 3}')$q$));
select pg_temp.caso('B no puede editar un registro de A', 'error:42501',
  pg_temp.intento('authenticated', '22222222-2222-4222-8222-222222222222', $q$update public.registros set datos = '{"kg": 9}' where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$q$));
select pg_temp.caso('A no puede subir version de un registro', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$update public.registros set version = 7 where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$q$));
select pg_temp.caso('A no puede editar un cuidado', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$update public.cuidados set datos = '{"titulo": "Cambio"}' where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'$q$));
select pg_temp.caso('B no puede editar un cuidado de A', 'error:42501',
  pg_temp.intento('authenticated', '22222222-2222-4222-8222-222222222222', $q$update public.cuidados set datos = '{"titulo": "X"}' where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'$q$));
select pg_temp.caso('nadie puede borrar registros ni cuidados', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$delete from public.registros where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$q$));

-- Borrado lógico con la función autorizada, y su efecto.
select pg_temp.caso('A borra lógicamente su mascota con la función', 'ok:1',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$select public.marcar_mascota_eliminada('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$q$));
select pg_temp.caso('tras el borrado, la mascota queda eliminada y con versión 2', 'true',
  (select (eliminada_en is not null and version = 2)::text from public.mascotas where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'));
select pg_temp.caso('tras el borrado, registro y cuidado quedan eliminados en cascada', 'true',
  (select (r.eliminada_en is not null and c.eliminada_en is not null)::text from public.registros r, public.cuidados c where r.id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' and c.id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'));
select pg_temp.caso('A sigue viendo su mascota eliminada (la sincronización necesita las lápidas)', 'ok:1',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$select 1 from public.mascotas where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('A no puede quitar eliminada_en para recuperar la mascota', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$update public.mascotas set eliminada_en = null where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$q$));
select pg_temp.caso('A no puede añadir un registro a una mascota eliminada', 'error:42501',
  pg_temp.intento('authenticated', '11111111-1111-4111-8111-111111111111', $q$insert into public.registros (id, user_id, mascota_id, tipo, fecha, datos) values ('99999999-9999-4999-8999-999999999999', '11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'peso', '2024-02-02', '{"kg": 3}')$q$));
select pg_temp.caso('B no puede borrar la mascota de A con la función', 'error:P0002',
  pg_temp.intento('authenticated', '22222222-2222-4222-8222-222222222222', $q$select public.marcar_mascota_eliminada('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$q$));
select pg_temp.caso('sin sesión la función no funciona', 'error:42501',
  pg_temp.intento('authenticated', null, $q$select public.marcar_mascota_eliminada('cccccccc-cccc-4ccc-8ccc-cccccccccccc')$q$));
select pg_temp.caso('anon no puede ejecutar la función de borrado', 'error:42501',
  pg_temp.intento('anon', null, $q$select public.marcar_mascota_eliminada('cccccccc-cccc-4ccc-8ccc-cccccccccccc')$q$));

-- Mecanismo del servidor: service_role conserva sus privilegios (no se amplía su uso aquí).
insert into public.mascotas (id, user_id, nombre, especie, nacimiento, personaje)
  values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '22222222-2222-4222-8222-222222222222', 'Servidor', 'perro', '2020-01-01', 'beagle');
select pg_temp.caso('service_role actualiza version (mecanismo del servidor)', 'ok:1',
  pg_temp.intento('service_role', null, $q$update public.mascotas set version = version + 1 where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'$q$));

-- Mínimo privilegio de service_role: solo lo que usan el servidor y las pruebas de integración.
select pg_temp.caso('service_role no puede borrar mascotas', 'error:42501',
  pg_temp.intento('service_role', null, $q$delete from public.mascotas where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'$q$));
select pg_temp.caso('service_role no puede actualizar registros', 'error:42501',
  pg_temp.intento('service_role', null, $q$update public.registros set version = version + 1 where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$q$));
select pg_temp.caso('service_role puede insertar registros (siembra de pruebas)', 'ok:1',
  pg_temp.intento('service_role', null, $q$insert into public.registros (id, user_id, mascota_id, tipo, fecha, datos) values ('ffffffff-ffff-4fff-8fff-ffffffffffff', '22222222-2222-4222-8222-222222222222', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'peso', '2024-04-01', '{"kg": 3}')$q$));
select pg_temp.caso('service_role puede insertar un registro de tipo cuidado', 'ok:1',
  pg_temp.intento('service_role', null, $q$insert into public.registros (id, user_id, mascota_id, tipo, fecha, datos) values ('99999999-9999-4999-8999-999999999101', '22222222-2222-4222-8222-222222222222', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'cuidado', '2024-04-02', '{"titulo": "Cepillado", "nota": "Semanal"}')$q$));
select pg_temp.caso('un tipo de registro fuera de la lista se rechaza (23514)', 'error:23514',
  pg_temp.intento('service_role', null, $q$insert into public.registros (id, user_id, mascota_id, tipo, fecha, datos) values ('99999999-9999-4999-8999-999999999102', '22222222-2222-4222-8222-222222222222', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'otro', '2024-04-02', '{}')$q$));
select pg_temp.caso('service_role no puede borrar cuidados', 'error:42501',
  pg_temp.intento('service_role', null, $q$delete from public.cuidados where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'$q$));
select pg_temp.caso('service_role no tiene TRUNCATE en mascotas, registros ni cuidados', '0',
  (select count(*)::text from (values ('public.mascotas'), ('public.registros'), ('public.cuidados')) t(tab)
    where has_table_privilege('service_role', tab, 'TRUNCATE')));
select pg_temp.caso('service_role no tiene REFERENCES ni TRIGGER en mascotas', '0',
  (select count(*)::text from (values ('REFERENCES'), ('TRIGGER')) p(priv)
    where has_table_privilege('service_role', 'public.mascotas', priv)));
select pg_temp.caso('service_role no tiene DELETE en mascotas, registros ni cuidados', '0',
  (select count(*)::text from (values ('public.mascotas'), ('public.registros'), ('public.cuidados')) t(tab)
    where has_table_privilege('service_role', tab, 'DELETE')));
-- service_role no ejecuta la función de borrado: el servidor no la usa.
select pg_temp.caso('service_role no puede ejecutar la función de borrado (catálogo)', 'false',
  has_function_privilege('service_role', 'public.marcar_mascota_eliminada(uuid)', 'EXECUTE')::text);
select pg_temp.caso('service_role no puede ejecutar la función de borrado (llamada)', 'error:42501',
  pg_temp.intento('service_role', null, $q$select public.marcar_mascota_eliminada('cccccccc-cccc-4ccc-8ccc-cccccccccccc')$q$));
-- service_role conserva SELECT e INSERT sobre mascotas (siembra y lectura de las pruebas de integración).
select pg_temp.caso('service_role lee mascotas (SELECT)', 'ok:1',
  pg_temp.intento('service_role', null, $q$select id from public.mascotas where id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'$q$));
select pg_temp.caso('service_role inserta mascotas (INSERT)', 'ok:1',
  pg_temp.intento('service_role', null, $q$insert into public.mascotas (id, user_id, nombre, especie, nacimiento, personaje) values ('99999999-9999-4999-8999-999999999999', '22222222-2222-4222-8222-222222222222', 'Siembra', 'gato', '2021-01-01', 'persa')$q$));
select pg_temp.caso('service_role conserva SELECT en mascotas (catálogo)', 'true',
  has_table_privilege('service_role', 'public.mascotas', 'SELECT')::text);
select pg_temp.caso('service_role conserva INSERT en mascotas (catálogo)', 'true',
  has_table_privilege('service_role', 'public.mascotas', 'INSERT')::text);

-- Catálogo: no queda ningún permiso ni política que permita escribir a authenticated.
select pg_temp.caso('authenticated no tiene privilegios de escritura de tabla en mascotas, registros ni cuidados', '0',
  (select count(*)::text from information_schema.role_table_grants
    where grantee = 'authenticated' and table_schema = 'public'
      and table_name in ('mascotas', 'registros', 'cuidados')
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')));
select pg_temp.caso('authenticated no tiene privilegios de escritura por columna', '0',
  (select count(*)::text from information_schema.column_privileges
    where grantee = 'authenticated' and table_schema = 'public'
      and table_name in ('mascotas', 'registros', 'cuidados')
      and privilege_type in ('INSERT', 'UPDATE')));
select pg_temp.caso('no hay políticas de escritura para authenticated en mascotas, registros ni cuidados', '0',
  (select count(*)::text from pg_policies
    where schemaname = 'public' and tablename in ('mascotas', 'registros', 'cuidados')
      and cmd <> 'SELECT' and 'authenticated' = any (roles::text[])));
select pg_temp.caso('mascotas conserva solo la política de lectura del dueño', 'SELECT',
  (select string_agg(cmd, ',') from pg_policies where schemaname = 'public' and tablename = 'mascotas'));
select pg_temp.caso('la función de borrado usa search_path fijado', 'true',
  (select (proconfig @> array['search_path=public, pg_temp'])::text from pg_proc
    where proname = 'marcar_mascota_eliminada' and pronamespace = 'public'::regnamespace));
select pg_temp.caso('la función de borrado es SECURITY DEFINER', 'true',
  (select prosecdef::text from pg_proc where proname = 'marcar_mascota_eliminada' and pronamespace = 'public'::regnamespace));
select pg_temp.caso('anon no puede ejecutar la función', 'false',
  has_function_privilege('anon', 'public.marcar_mascota_eliminada(uuid)', 'EXECUTE')::text);
select pg_temp.caso('authenticated sí puede ejecutar la función', 'true',
  has_function_privilege('authenticated', 'public.marcar_mascota_eliminada(uuid)', 'EXECUTE')::text);
select pg_temp.caso('service_role conserva UPDATE sobre mascotas', 'true',
  has_table_privilege('service_role', 'public.mascotas', 'UPDATE')::text);

-- anon no tiene ningún privilegio sobre las tablas de sincronización (TRUNCATE no pasa por RLS).
select pg_temp.caso('anon no tiene privilegios sobre mascotas, registros ni cuidados', '0',
  (select count(*)::text from (values ('public.mascotas'), ('public.registros'), ('public.cuidados')) t(tab), (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
    where has_table_privilege('anon', tab, priv)));
-- Ni authenticated ni service_role pueden vaciar la tabla (TRUNCATE no pasa por RLS).
select pg_temp.caso('ningún cliente ni service_role puede TRUNCATE mascotas', '0',
  (select count(*)::text from (values ('anon'), ('authenticated'), ('service_role')) r(rol)
    where has_table_privilege(r.rol, 'public.mascotas', 'TRUNCATE')));
-- La protección de crear_acceso_gratis se comprueba en supabase/pruebas/0004-acceso-gratis.sql.
select pg_temp.caso('mascotas no tiene triggers propios', '0',
  (select count(*)::text from pg_trigger where tgrelid = 'public.mascotas'::regclass and not tgisinternal));

select caso, esperado, obtenido, case when ok then 'OK' else 'FALLO' end as estado from resultados order by caso;

do $$
declare fallos integer;
begin
  select count(*) into fallos from resultados where not ok;
  if fallos > 0 then
    raise exception 'Fallos de permisos: %', fallos;
  end if;
  raise notice 'Todos los casos de permisos cumplen lo esperado (%).', (select count(*) from resultados);
end $$;

rollback;
