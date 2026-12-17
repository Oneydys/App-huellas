import {
  Bug,
  ClipboardList,
  Footprints,
  House,
  NotebookPen,
  Sparkles,
  PersonStanding,
  Pill,
  Puzzle,
  Scale,
  Stethoscope,
  Syringe,
  Volleyball,
  type LucideIcon,
} from "lucide-react";
import type { TipoActividad, TipoRegistro } from "@/lib/registros";

export const ICONOS_TIPO: Record<TipoRegistro, LucideIcon> = {
  vacuna: Syringe,
  desparasitacion: Bug,
  peso: Scale,
  visita: Stethoscope,
  observacion: NotebookPen,
  cuidado: Sparkles,
  medicamento: Pill,
  actividad: Volleyball,
};

/** Un icono por actividad: huellas para paseos, pelota para juegos, movimiento para ejercicio, juguete y casita en casa. */
export const ICONOS_ACTIVIDAD: Record<TipoActividad, LucideIcon> = {
  paseo: Footprints,
  juego: Volleyball,
  ejercicio: PersonStanding,
  "juego-casa": Puzzle,
  "exploracion-casa": House,
  "paseo-arnes": Footprints,
};

/** Iconos extra de los cuidados programados que no son un tipo de registro. */
export const ICONOS_CUIDADO_EXTRA = { limpieza: Sparkles, otro: ClipboardList } as const;

export function IconoTipo({ tipo, className }: { tipo: TipoRegistro | "limpieza" | "otro"; className?: string }) {
  const Icono = tipo === "limpieza" || tipo === "otro" ? ICONOS_CUIDADO_EXTRA[tipo] : ICONOS_TIPO[tipo];
  return <Icono aria-hidden className={className} />;
}
