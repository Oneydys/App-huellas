# Peluvet · Arquitectura de sincronización (criterio aprobado)

Estado: criterio de diseño. La sincronización del cliente todavía no está implementada.

## Principios

1. **`service_role` solo para el servidor que lo necesita.** Hoy: el webhook de Hotmart (`compras`, `accesos`). La sincronización de mascotas, registros y cuidados no lo usa.
2. **La sincronización usa el token del usuario autenticado.** Nunca `service_role`.
3. **Lecturas por RLS.** El cliente lee sus filas con `select` normal. Las filas eliminadas (con `eliminada_en`) también se leen, porque la sincronización las necesita para no reaparecer.
4. **Escrituras solo por funciones `security definer`.** Ninguna escritura directa de `authenticated` sobre `mascotas`, `registros` ni `cuidados`.
5. **Cada función**:
   - toma el usuario de `auth.uid()`; si es nulo, falla con `42501`;
   - no acepta `user_id` del cliente;
   - comprueba la propiedad de la mascota y de sus registros y cuidados antes de escribir;
   - compara `version_base` con la versión actual y falla con conflicto si no coincide;
   - calcula `version` y `actualizada_en` en la base de datos;
   - no permite quitar `eliminada_en` (las filas eliminadas no reaparecen);
   - tiene `set search_path = public`, referencias calificadas (`public.`, `auth.`), `revoke execute` de `public` y `anon`, y `grant execute` solo a `authenticated`.
6. **Borrado lógico en cascada.** `marcar_mascota_eliminada` marca la mascota y sus registros y cuidados en una transacción.
7. **Sin funciones de escritura hasta implementar el cliente.** Solo existe `marcar_mascota_eliminada`, ya aprobado.

## Consecuencia para las migraciones

- `authenticated` no debe tener INSERT ni UPDATE sobre `mascotas`, `registros` ni `cuidados`, ni de tabla ni por columna. Si los conservara, un cliente podría escribir sin pasar por la función: sin subir `version`, sin comprobar `version_base` y sin respetar el borrado lógico.
- Las políticas de INSERT y UPDATE quedan sin uso para el cliente; las escrituras las hará la función, que ejecuta como dueño.

## Estado de la 0003 (ajustada, no aplicada)

- `authenticated`: solo SELECT en `mascotas`, `registros` y `cuidados`, por RLS. Sin INSERT, UPDATE ni DELETE, de tabla ni por columna.
- Políticas: solo de lectura (`mascotas_leer`, `registros_leer`, `cuidados_leer`). Se elimina `mascotas_propias` (ALL) y no se crean políticas de escritura.
- Única función de escritura: `marcar_mascota_eliminada` (SECURITY DEFINER, `search_path = public, pg_temp`, EXECUTE solo para `authenticated`).
- `service_role` con mínimo privilegio sobre `mascotas`, `registros` y `cuidados`: en `mascotas` pierde DELETE, TRUNCATE, REFERENCES y TRIGGER (conserva SELECT, INSERT y UPDATE); en `registros` y `cuidados`, solo SELECT e INSERT. Lo usan el servidor y las pruebas de integración para sembrar datos y actualizar `version`. No se usa en la app para sincronizar. `compras` y `accesos` no cambian en esta migración.
- La migración va entre `begin` y `commit`. Si una sentencia falla, no queda nada aplicado.

Verificado en una base PostgreSQL local desechable (`supabase/pruebas/0003-permisos.sql`).

## Estado de la 0004 (no aplicada)

- Revoca EXECUTE de `crear_acceso_gratis` a `public`, `anon` y `authenticated`. No modifica 0001 ni 0002. En peluvet-desarrollo el resultado ya es el mismo; la migración deja el archivo igual que la base.
- El trigger `crear_acceso_gratis_al_registrar` sigue funcionando: PostgreSQL comprueba EXECUTE al crear el trigger, no al dispararlo (`supabase/pruebas/0004-acceso-gratis.sql`).
- `service_role` conserva EXECUTE; retirarlo sería una decisión aparte.

## Pendiente de implementar con la sincronización

- Funciones de escritura por tipo (mascota, registro, cuidado).
- Pruebas de aislamiento y de acceso no autorizado para cada función.
- Prueba de coherencia entre Zod (`lib/mascota.ts`, `lib/registros.ts`, `lib/cuidados.ts`) y las validaciones SQL.

## Regla para tablas futuras que dependen de mascotas

Toda tabla nueva que dependa de `mascotas` (por ejemplo, un futuro historial de fotos o vacunas con su propia tabla) debe:

1. Tener `user_id` y una clave foránea compuesta `(mascota_id, user_id)` hacia `mascotas (id, user_id)`.
2. Incorporarse a `marcar_mascota_eliminada`: marcar `eliminada_en` y subir `version` en sus filas de esa mascota, dentro de la misma función.
3. Añadir su caso en `supabase/pruebas/0003-permisos.sql` (o en la migración que la cree) y en `lib/backend/rls.test.ts`.

Si no se incorpora, la cascada lógica queda incompleta y esas filas seguirían visibles tras borrar la mascota.

## Servidor y cliente

- Los módulos de `lib/backend/` empiezan con `import "server-only"`. El paquete hace fallar el build si alguno llega al cliente.
- Importan `lib/backend` solo rutas de `app/api/`, `proxy.ts` y el webhook de Hotmart. Ningún componente de cliente lo importa.
- En pruebas (Vitest) el paquete se sustituye por `test/server-only.ts`, mediante alias en `vitest.config.mts` y `vitest.gate.mts`.

## Limpieza de filas de prueba (propuesta, no implementada)

Cada ejecución de `rls.test.ts` crea filas de las cuentas de prueba y las deja con borrado lógico. El bloque 2 crea como máximo 2 mascotas, 2 registros y 2 cuidados por ejecución. Opciones:

1. **Purga manual de filas de cuentas de prueba** (recomendada). Un script aparte, ejecutado a mano con la clave de servicio en el proyecto de desarrollo:
   - ids de las cuentas de prueba escritos explícitamente, nunca por patrón de correo;
   - solo filas con esos `user_id` y `eliminada_en` no nulo;
   - primero un conteo en una transacción con `ROLLBACK`; después el borrado, solo con aprobación explícita;
   - orden: `cuidados`, `registros`, `mascotas`;
   - nunca en producción ni con filas de otros `user_id`.
2. **Recrear las cuentas de prueba**: borrar los usuarios de prueba en Auth. Por las claves foráneas con `on delete cascade`, se eliminan sus mascotas, registros y cuidados. Requiere aprobación explícita.

Hasta que se decida, la acumulación es de pocas filas por ejecución y no afecta a datos reales.
