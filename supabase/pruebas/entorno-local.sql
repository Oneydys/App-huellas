-- Peluvet · Entorno local para probar permisos SQL. SOLO para un PostgreSQL local desechable.
-- NUNCA ejecutar en Supabase: reemplaza auth.uid() y cambia privilegios por defecto de public.
-- Imita lo que Supabase pone alrededor de public:
--   roles anon, authenticated y service_role; esquema auth con auth.users y auth.uid();
--   privilegios por defecto que Supabase concede a estos roles sobre las tablas de public;
--   y las revocaciones que se hicieron a mano en peluvet-desarrollo (TRUNCATE/REFERENCES/TRIGGER
--   de mascotas, y EXECUTE de crear_acceso_gratis).
--
-- Uso (solo en local):
--   psql -h <socket-local> -d <base-desechable> -v confirmar_entorno_local=1 -f supabase/pruebas/entorno-local.sql
-- Sin la variable, psql aborta. Con un servidor de Supabase también aborta (ver guarda SQL).

\set ON_ERROR_STOP 1
\if :{?confirmar_entorno_local}
\else
  do $$ begin raise exception 'ABORTADO: entorno-local.sql solo se ejecuta en un PostgreSQL local desechable (falta -v confirmar_entorno_local=1).'; end $$;
\endif

begin;

-- Guarda: aborta si el servidor no es local o si es un proyecto de Supabase (existe el rol authenticator).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticator')
     or (inet_server_addr() is not null
         and not (inet_server_addr() <<= '127.0.0.0/8'::inet or inet_server_addr() = '::1'::inet)) then
    raise exception 'ABORTADO: el servidor no es local o parece Supabase. entorno-local.sql no se aplica aquí.';
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);

create or replace function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

-- Rol que registra las cuentas en Supabase Auth. No es dueño de public ni de los triggers de 0002.
-- Sirve para probar el trigger con un rol distinto de postgres, como en la plataforma.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then create role supabase_auth_admin nologin; end if;
end $$;
grant usage on schema auth to supabase_auth_admin;
grant select, insert on auth.users to supabase_auth_admin;

commit;
