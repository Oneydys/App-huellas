-- Peluvet · Entorno local para probar permisos SQL. SOLO para un PostgreSQL local desechable.
-- NUNCA ejecutar en Supabase. Imita lo que Supabase pone alrededor de public:
--   roles anon, authenticated y service_role; esquema auth con auth.users y auth.uid();
--   privilegios por defecto que Supabase concede a estos roles sobre las tablas de public;
--   y las revocaciones que se hicieron a mano en peluvet-desarrollo (TRUNCATE/REFERENCES/TRIGGER
--   de mascotas, y EXECUTE de crear_acceso_gratis).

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
