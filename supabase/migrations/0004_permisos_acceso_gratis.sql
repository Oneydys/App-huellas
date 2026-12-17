-- Peluvet · Migración 0004: retirar EXECUTE de crear_acceso_gratis a PUBLIC, anon y authenticated.
-- BORRADOR: no aplicada. Se aplica solo tras revisión y autorización explícita en peluvet-desarrollo.
--
-- Motivo: en peluvet-desarrollo estos permisos ya están retirados a mano, pero 0002 no lo contiene.
-- Al reconstruir la base desde las migraciones, las ACL por defecto de Supabase concederían EXECUTE a
-- anon y authenticated. Esta migración deja el archivo igual que la base.
--
-- Efecto en la base actual: ninguno. La ACL ya es {postgres=X/postgres, service_role=X/postgres}, y
-- revocar un privilegio que no existe no falla. La migración es idempotente.
--
-- Por qué el trigger sigue funcionando: PostgreSQL comprueba EXECUTE sobre la función del trigger al
-- crearlo (con el rol que lo crea, postgres), no al dispararlo. La función es SECURITY DEFINER y pertenece a
-- postgres, así que su INSERT en accesos se ejecuta con los permisos de postgres.
--
-- service_role conserva EXECUTE. El trigger no lo necesita; retirarlo sería una decisión aparte.
-- No modifica 0001 ni 0002, ni el trigger crear_acceso_gratis_al_registrar.

begin;

revoke execute on function public.crear_acceso_gratis() from public, anon, authenticated;

commit;
