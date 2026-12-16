// Sustituto de "server-only" para Vitest. Fuera de Next, el paquete real lanza error al importarse.
// Solo se usa en vitest.config.mts y vitest.gate.mts (alias). En la app real, "server-only" sigue activo.
export {};
