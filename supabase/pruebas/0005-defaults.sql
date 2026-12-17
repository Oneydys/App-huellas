-- Pruebas locales de 0005 (privilegios por defecto de tablas y secuencias en public).
-- SOLO en un PostgreSQL local desechable. Termina en ROLLBACK: no deja datos ni objetos.
--
-- Uso (local):
--   psql -h <socket-local> -d <base-desechable> -v confirmar_entorno_local=1 -f supabase/pruebas/0005-defaults.sql
-- Sin la variable, psql aborta.

\set ON_ERROR_STOP 1
\if :{?confirmar_entorno_local}
\else
  do $$ begin raise exception 'ABORTADO: 0005-defaults.sql solo se ejecuta en un PostgreSQL local desechable (falta -v confirmar_entorno_local=1).'; end $$;
\endif

begin;

-- Guarda: aborta si el servidor parece Supabase.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticator')
     or (inet_server_addr() is not null
         and not (inet_server_addr() <<= '127.0.0.0/8'::inet or inet_server_addr() = '::1'::inet)) then
    raise exception 'ABORTADO: el servidor no es local o parece Supabase.';
  end if;
end $$;

create or replace function pg_temp.caso(nombre text, esperado boolean, obtenido boolean) returns void
language plpgsql as $$
begin
  if esperado is distinct from obtenido then
    raise exception 'FALLO: % (esperado %, obtenido %)', nombre, esperado, obtenido;
  end if;
  raise notice 'OK: %', nombre;
end $$;

create or replace function pg_temp.intento(sentencia text) returns text
language plpgsql as $$
begin
  execute sentencia;
  return 'ok';
exception when others then
  return 'error:' || sqlstate;
end $$;

-- ---------------------------------------------------------------------------
-- A. Objetos existentes: 0005 no los cambia (estado tras 0001-0004).
-- ---------------------------------------------------------------------------
select pg_temp.caso('accesos: anon sin ningún privilegio', false,
  has_table_privilege('anon','public.accesos','SELECT') or has_table_privilege('anon','public.accesos','INSERT') or has_table_privilege('anon','public.accesos','UPDATE') or has_table_privilege('anon','public.accesos','DELETE') or has_table_privilege('anon','public.accesos','TRUNCATE'));
select pg_temp.caso('accesos: authenticated solo SELECT', true,
  has_table_privilege('authenticated','public.accesos','SELECT') and not (has_table_privilege('authenticated','public.accesos','INSERT') or has_table_privilege('authenticated','public.accesos','UPDATE') or has_table_privilege('authenticated','public.accesos','DELETE') or has_table_privilege('authenticated','public.accesos','TRUNCATE')));
select pg_temp.caso('accesos: service_role conserva todo (webhook/servidor)', true,
  has_table_privilege('service_role','public.accesos','SELECT') and has_table_privilege('service_role','public.accesos','INSERT') and has_table_privilege('service_role','public.accesos','UPDATE') and has_table_privilege('service_role','public.accesos','DELETE'));
select pg_temp.caso('compras: anon y authenticated sin privilegios', false,
  has_table_privilege('anon','public.compras','SELECT') or has_table_privilege('authenticated','public.compras','SELECT') or has_table_privilege('authenticated','public.compras','INSERT'));
select pg_temp.caso('compras: service_role puede leer, insertar y actualizar (webhook de Hotmart)', true,
  has_table_privilege('service_role','public.compras','SELECT') and has_table_privilege('service_role','public.compras','INSERT') and has_table_privilege('service_role','public.compras','UPDATE'));
select pg_temp.caso('mascotas: authenticated lee; anon nada', true,
  has_table_privilege('authenticated','public.mascotas','SELECT') and not has_table_privilege('anon','public.mascotas','SELECT'));
select pg_temp.caso('mascotas: service_role sin DELETE ni TRUNCATE (0003)', true,
  not has_table_privilege('service_role','public.mascotas','DELETE') and not has_table_privilege('service_role','public.mascotas','TRUNCATE'));
select pg_temp.caso('ningún ACL de tabla existente concede nada a PUBLIC ni a anon', true,
  not exists (
    select 1 from pg_class c, aclexplode(c.relacl) a
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and (a.grantee = 0 or a.grantee = (select oid from pg_roles where rolname = 'anon'))
  ));

-- ---------------------------------------------------------------------------
-- B. Defaults: postgres no concede nada a PUBLIC/anon/authenticated/service_role en tablas ni secuencias.
-- ---------------------------------------------------------------------------
select pg_temp.caso('defaults de tablas y secuencias de postgres: ningún grant a esos roles', true,
  not exists (
    select 1 from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace, aclexplode(d.defaclacl) a
    where n.nspname = 'public' and d.defaclrole = 'postgres'::regrole and d.defaclobjtype in ('r','S')
      and (a.grantee = 0 or a.grantee in (select oid from pg_roles where rolname in ('anon','authenticated','service_role')))
  ));

-- Decisión 2: los defaults de FUNCIONES de postgres no se tocan (anon/authenticated/service_role siguen).
select pg_temp.caso('defaults de funciones de postgres intactos (anon, authenticated, service_role)', true,
  (select count(*) from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace, aclexplode(d.defaclacl) a
    where n.nspname = 'public' and d.defaclrole = 'postgres'::regrole and d.defaclobjtype = 'f' and a.privilege_type = 'EXECUTE'
      and a.grantee in (select oid from pg_roles where rolname in ('anon','authenticated','service_role'))) = 3);

-- supabase_admin: sus defaults no cambian (se comparan con el texto de su ACL tal como se construyó).
select pg_temp.caso('defaults de supabase_admin sin cambios (tablas, secuencias y funciones)', true,
  (select count(*) from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace
    where n.nspname = 'public' and d.defaclrole = 'supabase_admin'::regrole
      and ((d.defaclobjtype = 'r' and d.defaclacl::text = '{anon=arwdDxt/supabase_admin,authenticated=arwdDxt/supabase_admin,service_role=arwdDxt/supabase_admin}')
        or (d.defaclobjtype = 'S' and d.defaclacl::text = '{anon=rwU/supabase_admin,authenticated=rwU/supabase_admin,service_role=rwU/supabase_admin}')
        or (d.defaclobjtype = 'f' and d.defaclacl::text = '{anon=X/supabase_admin,authenticated=X/supabase_admin,service_role=X/supabase_admin}'))) = 3);

-- ---------------------------------------------------------------------------
-- C. Objetos NUEVOS creados por postgres tras 0005 (dentro de la transacción).
-- ---------------------------------------------------------------------------
create table public.tmp_0005_t (id int);
create sequence public.tmp_0005_s;

select pg_temp.caso('tabla nueva: anon, authenticated y service_role sin SELECT ni INSERT', false,
  has_table_privilege('anon','public.tmp_0005_t','SELECT') or has_table_privilege('anon','public.tmp_0005_t','INSERT')
  or has_table_privilege('authenticated','public.tmp_0005_t','SELECT') or has_table_privilege('authenticated','public.tmp_0005_t','INSERT')
  or has_table_privilege('service_role','public.tmp_0005_t','SELECT') or has_table_privilege('service_role','public.tmp_0005_t','INSERT'));
select pg_temp.caso('tabla nueva: ACL solo para postgres (ninguna entrada de PUBLIC ni de otros roles)', true,
  not exists (select 1 from pg_class c, aclexplode(c.relacl) a
    where c.oid = 'public.tmp_0005_t'::regclass and a.grantee <> (select oid from pg_roles where rolname = 'postgres')));
select pg_temp.caso('secuencia nueva: anon, authenticated, service_role y PUBLIC sin USAGE', false,
  has_sequence_privilege('anon','public.tmp_0005_s','USAGE') or has_sequence_privilege('authenticated','public.tmp_0005_s','USAGE')
  or has_sequence_privilege('service_role','public.tmp_0005_s','USAGE')
  or exists (select 1 from pg_class c, aclexplode(c.relacl) a where c.oid = 'public.tmp_0005_s'::regclass and a.grantee = 0));

-- Un GRANT explícito sí funciona, y solo concede lo que se pide.
grant select on public.tmp_0005_t to authenticated;
grant insert on public.tmp_0005_t to service_role;
select pg_temp.caso('GRANT explícito a authenticated: SELECT sí, INSERT no', true,
  has_table_privilege('authenticated','public.tmp_0005_t','SELECT') and not has_table_privilege('authenticated','public.tmp_0005_t','INSERT'));
select pg_temp.caso('GRANT explícito a service_role: INSERT sí, SELECT no; anon nada', true,
  has_table_privilege('service_role','public.tmp_0005_t','INSERT') and not has_table_privilege('service_role','public.tmp_0005_t','SELECT')
  and not has_table_privilege('anon','public.tmp_0005_t','SELECT'));

-- ---------------------------------------------------------------------------
-- D. Funciones nuevas (decisión 2 y 3): EXECUTE de PUBLIC se mantiene, y la revocación explícita lo quita.
-- ---------------------------------------------------------------------------
create function public.tmp_0005_f() returns int language sql as $$ select 1 $$;
select pg_temp.caso('función nueva sin revocación: anon hereda EXECUTE vía PUBLIC (por eso hace falta la revocación explícita)', true,
  has_function_privilege('anon','public.tmp_0005_f()','EXECUTE'));
revoke all on function public.tmp_0005_f() from public, anon, authenticated;
select pg_temp.caso('función con revocación explícita: anon y authenticated sin EXECUTE', false,
  has_function_privilege('anon','public.tmp_0005_f()','EXECUTE') or has_function_privilege('authenticated','public.tmp_0005_f()','EXECUTE'));
select pg_temp.caso('función con revocación explícita: service_role conserva EXECUTE', true,
  has_function_privilege('service_role','public.tmp_0005_f()','EXECUTE'));

-- ---------------------------------------------------------------------------
-- E. Operaciones legítimas (datos de prueba que se revierten).
-- ---------------------------------------------------------------------------
insert into auth.users (id) values ('aaaaaaaa-0005-0000-0000-000000000001');

-- E1. Webhook de Hotmart como service_role: insertar (upsert) y actualizar compras.
set local role service_role;
select pg_temp.caso('servicio: insertar compra nueva', true,
  pg_temp.intento($s$insert into public.compras (transaccion, correo_hash, evento, estado, recibido_en)
    values ('TX-0005-PRUEBA', repeat('a', 64), 'compra', 'activa', now())$s$) = 'ok');
select pg_temp.caso('servicio: upsert por transacción (ON CONFLICT DO UPDATE)', true,
  pg_temp.intento($s$insert into public.compras (transaccion, correo_hash, evento, estado, recibido_en)
    values ('TX-0005-PRUEBA', repeat('a', 64), 'compra', 'reembolsada', now())
    on conflict (transaccion) do update set estado = excluded.estado$s$) = 'ok');
select pg_temp.caso('servicio: actualizar accesos (activo)', true,
  pg_temp.intento($s$update public.accesos set activo = false where user_id = 'aaaaaaaa-0005-0000-0000-000000000001'$s$) = 'ok');
reset role;

-- E2. Usuario autenticado: ve su acceso (RLS) y no puede escribir accesos ni compras.
set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-0005-0000-0000-000000000001';
select pg_temp.caso('authenticated: lee su propio acceso', true,
  (select count(*) from public.accesos) = 1);
select pg_temp.caso('authenticated: no puede escribir accesos (42501)', true,
  pg_temp.intento($s$update public.accesos set activo = true$s$) = 'error:42501');
select pg_temp.caso('authenticated: no puede leer compras (42501)', true,
  pg_temp.intento($s$select 1 from public.compras$s$) = 'error:42501');
reset role;

-- E3. anon: sin acceso a tablas.
set local role anon;
select pg_temp.caso('anon: no puede leer mascotas (42501)', true,
  pg_temp.intento($s$select 1 from public.mascotas$s$) = 'error:42501');
select pg_temp.caso('anon: no puede leer accesos (42501)', true,
  pg_temp.intento($s$select 1 from public.accesos$s$) = 'error:42501');
reset role;

rollback;
