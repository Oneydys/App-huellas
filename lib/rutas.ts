import { usePathname } from "next/navigation";

/**
 * Rutas del panel. La demostración vive en /demo y reutiliza las mismas pantallas (reescritura en
 * next.config.ts). /app exige sesión real cuando Supabase está configurado; /demo nunca.
 */
export const BASE_APP = "/app";
export const BASE_DEMO = "/demo";
export const BASE_DEMOSTRACION = "/demostracion";

/** Devuelve /demo si la ruta actual es de la demostración; si no, /app. */
export function baseDelPanel(ruta: string | null): typeof BASE_APP | typeof BASE_DEMO | typeof BASE_DEMOSTRACION {
  if (ruta === BASE_DEMOSTRACION || (ruta?.startsWith(`${BASE_DEMOSTRACION}/`) ?? false)) return BASE_DEMOSTRACION;
  return ruta === BASE_DEMO || (ruta?.startsWith(`${BASE_DEMO}/`) ?? false) ? BASE_DEMO : BASE_APP;
}

/** Base de los enlaces del panel según la ruta en la que está el usuario. */
/** true en la demostración: sin escrituras, así que no se muestran botones de cambiar datos. */
export function useSoloLectura(): boolean {
  return useBaseDelPanel() === BASE_DEMOSTRACION;
}

export function useBaseDelPanel(): typeof BASE_APP | typeof BASE_DEMO | typeof BASE_DEMOSTRACION {
  return baseDelPanel(usePathname());
}
