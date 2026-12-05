"use client";

import { Marco } from "@/components/marco";
import { NavInferior } from "@/components/nav-inferior";
import { ProveedorRegistroRapido } from "@/components/registro-rapido";
import { ProveedorAvisos } from "@/components/toast";
import { Chip } from "@/components/ui/chip";
import { PLANTILLA } from "@/lib/plantilla";
import { BotonLink } from "@/components/ui/boton";

/**
 * Marco de la demostración: mismas pantallas que la app, con Milo y Toby, y sin redirecciones de acceso.
 * Solo lectura: el almacén inyectado ignora cualquier acción que no sea cambiar de mascota.
 */
export function CapaDemostracion({ children }: { children: React.ReactNode }) {
  return (
    <ProveedorAvisos>
    <ProveedorRegistroRapido>
    <Marco conNav>
      <div className="flex flex-col items-start gap-2 rounded-control bg-hundido p-3">
        <Chip tono="naranja">DEMO</Chip>
        <p className="w-full text-cuerpo text-suave-texto" style={{ textWrap: "wrap" }}>{PLANTILLA.textos.avisoDemo}</p>
      </div>
      <div className="demo-contenido mt-4">{children}</div>
      <div className="no-imprimir mt-6">
        <BotonLink href="/paywall" className="min-h-16!">
          Entra al carnet de mi mascota
        </BotonLink>
      </div>
    </Marco>
    <NavInferior />
    </ProveedorRegistroRapido>
    </ProveedorAvisos>
  );
}
