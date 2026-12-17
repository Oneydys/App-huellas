-- Migración 0005: privilegios por defecto mínimos para objetos NUEVOS de public.
--
-- Qué hace:
--   * Quita de los privilegios por defecto de TABLAS y SECUENCIAS de public, creadas por postgres,
--     los permisos de PUBLIC, anon, authenticated y service_role.
--   * Una tabla o secuencia nueva sin GRANT explícito deja de ser accesible para cualquier rol.
--
-- Qué NO hace:
--   * No cambia ningún objeto existente (tablas, secuencias, funciones, triggers, políticas ni ACL
--     actuales). accesos, compras y mascotas conservan sus privilegios.
--   * No cambia los privilegios por defecto de FUNCIONES. PostgreSQL mantiene EXECUTE para PUBLIC en
--     funciones nuevas, así que toda migración que cree una función debe revocar EXECUTE explícitamente
--     (ver 0003 y 0004, y la prueba estática de lib/backend/sql-migraciones.test.ts).
--   * No modifica los privilegios por defecto de supabase_admin.
--
-- Regla para migraciones futuras: toda tabla o secuencia nueva de public debe recibir en la misma
-- migración sus GRANT explícitos, incluido service_role si el servidor lo necesita.

begin;

alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated, service_role;

commit;
