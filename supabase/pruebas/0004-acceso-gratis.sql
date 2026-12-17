-- Peluvet · Pruebas de la migración 0004 y del trigger de acceso gratis.
-- SOLO para un PostgreSQL local desechable: entorno-local.sql, 0001, 0002, 0003 y 0004 ya cargados.
-- Todo corre dentro de una transacción que termina en ROLLBACK: no deja datos.
-- Uso:  psql -d peluvet_prueba -v ON_ERROR_STOP=1 -v confirmar_entorno_local=1 -f supabase/pruebas/0004-acceso-gratis.sql
-- Termina con error si algo no cumple lo esperado. Sin la variable confirmar_entorno_local, psql aborta.

\set ON_ERROR_STOP 1
\if :{?confirmar_entorno_local}
\else
  do $$ begin raise exception 'ABORTADO: solo en PostgreSQL local desechable, con entorno-local.sql (falta -v confirmar_entorno_local=1).'; end $$;
\endif
begin;

-- 1. El trigger sigue creando el acceso gratis al registrar una cuenta.
-- La cuenta la registra un rol distinto del dueño, como hace Auth en la plataforma (supabase_auth_admin).
-- Limitación: en local, supabase_auth_admin es un rol simulado; en la plataforma el rol real puede diferir.
set local role supabase_auth_admin;
insert into auth.users (id) values ('33333333-3333-4333-8333-333333333333');
reset role;
do $$
begin
  if not exists (
    select 1 from public.accesos
     where user_id = '33333333-3333-4333-8333-333333333333' and plan = 'gratis' and activo
  ) then
    raise exception 'FALLO: el trigger no creó el acceso gratis tras la revocación';
  end if;
end $$;

-- 2. Ningún cliente puede ejecutar la función directamente. has_function_privilege también tiene en cuenta PUBLIC.
do $$
begin
  if has_function_privilege('anon', 'public.crear_acceso_gratis()', 'EXECUTE') then
    raise exception 'FALLO: anon tiene EXECUTE sobre crear_acceso_gratis';
  end if;
  if has_function_privilege('authenticated', 'public.crear_acceso_gratis()', 'EXECUTE') then
    raise exception 'FALLO: authenticated tiene EXECUTE sobre crear_acceso_gratis';
  end if;
end $$;

-- 3. Llamada real como anon y como authenticated: debe fallar por permisos (42501), no por la función.
set local role anon;
do $$
begin
  perform public.crear_acceso_gratis();
  raise exception 'FALLO: anon pudo llamar a crear_acceso_gratis';
exception when insufficient_privilege then
  null;
end $$;
reset role;

set local role authenticated;
do $$
begin
  perform public.crear_acceso_gratis();
  raise exception 'FALLO: authenticated pudo llamar a crear_acceso_gratis';
exception when insufficient_privilege then
  null;
end $$;
reset role;

-- 4. service_role conserva EXECUTE (decisión documentada en 0004; no se retira aquí).
do $$
begin
  if not has_function_privilege('service_role', 'public.crear_acceso_gratis()', 'EXECUTE') then
    raise exception 'FALLO: service_role perdió EXECUTE, que 0004 no debía retirar';
  end if;
end $$;

select 'OK: 0004 y trigger de acceso gratis' as resultado;

rollback;
