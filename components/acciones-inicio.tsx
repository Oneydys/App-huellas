"use client";

import { BotonLink } from "@/components/ui/boton";
import { Esqueleto } from "@/components/ui/esqueleto";
import { destinoContinuar, useAccesoRealConfigurado } from "@/lib/acceso-real";
import { useHuellas } from "@/lib/store/hooks";

/** Botones de la portada: cambian si ya hay una mascota guardada en este dispositivo. El principal mide 64 px en la portada. */
export function AccionesInicio() {
  const { listo, estado, mascota } = useHuellas();
  // Modificador "!" de Tailwind 4: sustituye el mínimo de 56 px de la variante primaria, sin depender del orden del CSS.
  const principal = "min-h-16! md:w-full";
  const configurado = useAccesoRealConfigurado();

  if (!listo) {
    return (
      <div className="flex flex-col gap-3">
        <Esqueleto className="h-16 rounded-control" />
        <Esqueleto className="h-12 rounded-control" />
      </div>
    );
  }

  if (mascota) {
    // La demostración de Milo se ve siempre, también cuando ya hay una mascota guardada en este dispositivo.
    return (
      <div className="flex flex-col gap-3">
        <BotonLink id="cta-demo-milo" data-evento="ver-demostracion" href="/demostracion" variante="secundario">
          Entra al carnet de Milo
        </BotonLink>
        <BotonLink id="cta-inicio-arriba" data-evento="inicio-compra" href={destinoContinuar(estado.accesoSimulado, configurado)} className={principal}>
          Continuar con {mascota.nombre}
        </BotonLink>
        <BotonLink id="cta-otra-mascota" data-evento="crear-otra-mascota" href="/onboarding" variante="secundario">
          Crear el carnet de otra mascota
        </BotonLink>
      </div>
    );
  }

  // Dos accesos: demostración con Milo (ruta independiente, sin registro ni pago) y creación del carnet propio.
  return (
    <div className="flex flex-col gap-3">
      <BotonLink id="cta-demo-milo" data-evento="ver-demostracion" href="/demostracion" variante="secundario">
        Entra al carnet de Milo
      </BotonLink>
      <BotonLink id="cta-inicio-arriba" data-evento="inicio-compra" href="/paywall" className={principal}>
        Entra al carnet de mi mascota
      </BotonLink>
    </div>
  );
}

/**
 * CTA principal que se repite en la portada (a mitad y al final). Misma acción que el botón de arriba:
 * crear el carnet, o continuar si ya hay una mascota guardada en este dispositivo.
 */
export function CtaPrincipal({ id }: { id: string }) {
  const configurado = useAccesoRealConfigurado();
  const { listo, estado, mascota } = useHuellas();
  if (!listo) return null;
  return (
    <BotonLink
      id={id}
      data-evento="inicio-compra"
      href={mascota ? destinoContinuar(estado.accesoSimulado, configurado) : "/paywall"}
      className="min-h-16! md:w-full"
    >
      {mascota ? `Continuar con ${mascota.nombre}` : "Crear el carnet de mi mascota"}
    </BotonLink>
  );
}
