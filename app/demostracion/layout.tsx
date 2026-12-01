"use client";

import { useState } from "react";
import { CapaDemostracion } from "@/components/capa-demostracion";
import { hoyISO } from "@/lib/fechas";
import { almacenDemoCompartido } from "@/lib/store/almacen-demo";
import { ContextoAlmacen } from "@/lib/store/contexto";

/** Demostración pública con Milo y Toby. Ruta independiente de /app: no usa sesiones ni datos reales. */
export default function LayoutDemostracion({ children }: { children: React.ReactNode }) {
  const [almacen] = useState(() => almacenDemoCompartido(hoyISO()));
  return (
    <ContextoAlmacen.Provider value={almacen}>
      <CapaDemostracion>{children}</CapaDemostracion>
    </ContextoAlmacen.Provider>
  );
}
