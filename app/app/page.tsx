"use client";

import { Pencil, Siren } from "lucide-react";
import { useState } from "react";
import { aplicarEdicionMascota, FormularioEdicion } from "@/components/formulario-edicion-mascota";
import { Hoja } from "@/components/ui/hoja";
import { useSoloLectura } from "@/lib/rutas";
import Link from "next/link";
import { ActividadHoy } from "@/components/actividad-hoy";
import { CuidadoDestacado } from "@/components/cuidado";
import { IconoTipo } from "@/components/iconos";
import { useRegistroRapido } from "@/components/registro-rapido";
import { SelectorMascota } from "@/components/selector-mascota";
import { SinMascota } from "@/components/sin-mascota";
import { TarjetaCarnet } from "@/components/tarjeta-carnet";
import { TarjetaHuella } from "@/components/tarjeta-huella";
import { Aviso } from "@/components/ui/aviso";
import { Aparece, Escalonado } from "@/components/ui/aparece";
import { Boton, BotonLink } from "@/components/ui/boton";
import { Chip } from "@/components/ui/chip";
import { Logotipo } from "@/components/ui/mascota-avatar";
import { useHechoHoy } from "@/components/use-hecho-hoy";
import { estadoDeCategoria, estadoDelMes, ETIQUETA_ESTADO_CATEGORIA, type EstadoCategoria } from "@/lib/calendario-vivo";
import { diasEntre, describirDias, formatearFecha } from "@/lib/fechas";
import { PLANTILLA } from "@/lib/plantilla";
import { ETIQUETA_TIPO, pesoActual } from "@/lib/registros";
import { useVistaMascota } from "@/lib/store/vistas";
import { useBaseDelPanel } from "@/lib/rutas";

const CATEGORIAS = ["vacuna", "desparasitacion", "peso", "visita"] as const;
const TONO: Record<EstadoCategoria, "exito" | "naranja" | "aviso" | "neutro"> = {
  "al-dia": "exito",
  proximo: "naranja",
  pasada: "aviso",
  "sin-registro": "neutro",
};
const CORTO: Record<EstadoCategoria, string> = {
  "al-dia": "Sin fechas pasadas",
  proximo: "Próximo",
  pasada: "Pasó la fecha",
  "sin-registro": "Sin registro",
};

export default function Inicio() {
  const base = useBaseDelPanel();
  const soloLectura = useSoloLectura();
  const { mascota, hoy, registros, calendario, destacado, despachar } = useVistaMascota();
  // Demostración: abre el formulario de la mascota en solo lectura (el mismo que en Mis mascotas).
  const [editandoDemo, setEditandoDemo] = useState(false);
  const { abrir } = useRegistroRapido();
  const hechoHoy = useHechoHoy();
  if (!mascota || !calendario) return <SinMascota />;

  const mes = estadoDelMes(calendario.propuestas, registros, mascota.id, hoy);
  const categorias = CATEGORIAS.map((c) => estadoDeCategoria(c, registros, calendario.propuestas, mascota.id));
  const sePuedeHacerYa = destacado && destacado.categoria !== "peso" && destacado.categoria !== "medicamento";

  return (
    <Escalonado className="flex flex-col gap-6">
      <Aparece className="flex flex-col gap-4">
        <Logotipo />
        <SelectorMascota />
      </Aparece>

      {/* Bloque principal: la tarjeta de la mascota sobre una forma turquesa. */}
      <Aparece>
        <div className="relative overflow-hidden rounded-tarjeta bg-turquesa/25 p-3">
          <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-turquesa/50" />
          <span aria-hidden className="pointer-events-none absolute -bottom-12 -left-8 size-32 rounded-full bg-naranja/25" />
          <div className="relative">
            <TarjetaCarnet mascota={mascota} hoy={hoy} />
            {soloLectura ? (
              <Boton variante="secundario" className="mt-3 w-full bg-papel" onClick={() => setEditandoDemo(true)}>
                <Pencil aria-hidden className="size-5" />
                Editar datos de {mascota.nombre}
              </Boton>
            ) : (
              <BotonLink
                href={`${base}/mascotas?editar=${encodeURIComponent(mascota.id)}`}
                variante="secundario"
                className="mt-3 w-full bg-papel"
              >
                Editar datos de {mascota.nombre}
              </BotonLink>
            )}
          </div>
        </div>
      </Aparece>

      <Aparece>
        <ActividadHoy mascota={mascota} registros={registros} hoy={hoy} alRegistrar={() => abrir({ tipo: "actividad" })} />
      </Aparece>

      <Aparece className="flex flex-col gap-3">
        <h2 className="text-titulo font-black">Próximo cuidado de {mascota.nombre}</h2>
        {destacado ? (
          <CuidadoDestacado propuesta={destacado}>
            <div className="mt-4 flex flex-col gap-2">
              {!soloLectura && (sePuedeHacerYa ? (
                <Boton onClick={() => hechoHoy(destacado)}>Hecho hoy</Boton>
              ) : destacado.categoria === "peso" ? (
                <Boton onClick={() => abrir({ tipo: "peso" })}>Anotar su peso</Boton>
              ) : null)}
              <BotonLink href={`${base}/calendario`} variante="secundario" className="bg-papel">
                Ver el calendario
              </BotonLink>
            </div>
          </CuidadoDestacado>
        ) : (
          <Aviso>Agrega un registro y el Calendario Vivo propondrá lo que sigue.</Aviso>
        )}
      </Aparece>

      <Aparece className="flex flex-col gap-3">
        <h2 className="text-titulo font-black">Este mes</h2>
        <dl className="grid grid-cols-3 gap-3 text-center">
          {[
            { n: mes.paraEsteMes, t: "por hacer" },
            { n: mes.hechosEsteMes, t: "hechos" },
            { n: mes.pasaronFecha, t: "con fecha pasada" },
          ].map(({ n, t }) => (
            <div key={t} className="rounded-tarjeta bg-hundido px-2 py-3">
              <dt className="sr-only">{t}</dt>
              <dd className="text-display font-black tabular-nums">{n}</dd>
              <dd className="text-etiqueta font-bold text-suave-texto" aria-hidden>
                {t}
              </dd>
            </div>
          ))}
        </dl>
        {/* Con dos columnas, «Desparasitación» solo cabe a partir de 430 px: por debajo, el icono va sobre la etiqueta y en 320 px es una columna. */}
        <ul className="grid grid-cols-1 gap-3 min-[375px]:grid-cols-2">
          {categorias.map((c) => (
            <li key={c.categoria}>
              <Link
                href={c.categoria === "peso" || c.categoria === "vacuna" ? "/app/carnet" : "/app/calendario"}
                aria-label={`${ETIQUETA_TIPO[c.categoria]}: ${ETIQUETA_ESTADO_CATEGORIA[c.estado]}${c.ultimo ? `, último registro ${formatearFecha(c.ultimo.fecha)}` : ""}`}
                className="flex h-full min-h-28 flex-col gap-2 rounded-tarjeta bg-papel p-3 shadow-calida transition-transform duration-[120ms] active:scale-[0.98] min-[430px]:p-4"
              >
                <span className="flex flex-col items-start gap-1 text-cuerpo font-black min-[430px]:flex-row min-[430px]:items-center min-[430px]:gap-2">
                  <IconoTipo tipo={c.categoria} className="size-4 shrink-0 text-naranja" />
                  {ETIQUETA_TIPO[c.categoria]}
                </span>
                <Chip tono={TONO[c.estado]} className="self-start">
                  {CORTO[c.estado]}
                </Chip>
                <span className="text-cuerpo text-suave-texto">
                  {c.ultimo
                    ? `Último: ${describirDias(diasEntre(hoy, c.ultimo.fecha)).toLowerCase()}${
                        c.proxima && c.estado !== "pasada" ? ` · próximo ${describirDias(diasEntre(hoy, c.proxima.fecha)).toLowerCase()}` : ""
                      }`
                    : "Toca para ver más"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-cuerpo text-suave-texto">
          «Sin fechas pasadas» significa que no hay fechas vencidas según lo que registraste. {PLANTILLA.textos.avisoOrientativo}
        </p>
      </Aparece>

      <Aparece>
        <Link
          href={`${base}/urgencia`}
          className="flex items-center gap-3 rounded-tarjeta bg-hundido p-4 transition-transform duration-[120ms] active:scale-[0.98]"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-control bg-papel text-error">
            <Siren aria-hidden className="size-5" />
          </span>
          <span>
            <span className="block text-cuerpo font-black">¿Algo te preocupa?</span>
            <span className="block text-cuerpo text-suave-texto">Revisa señales de alerta y cuándo llamar a tu veterinario.</span>
          </span>
        </Link>
      </Aparece>

      <Aparece>
        <TarjetaHuella />
      </Aparece>

      <Aparece>
        <p className="text-center text-cuerpo text-suave-texto">{PLANTILLA.textos.avisoNoVeterinario}</p>
      </Aparece>
      {soloLectura && (
        <Hoja abierta={editandoDemo} titulo={`Editar a ${mascota.nombre}`} alCerrar={() => setEditandoDemo(false)}>
          {editandoDemo && (
            <FormularioEdicion
              mascota={mascota}
              hoy={hoy}
              pesoAnterior={pesoActual(registros, mascota.id)?.kg}
              alGuardar={(m, pesoNuevo) => {
                aplicarEdicionMascota(despachar, hoy, m, pesoNuevo);
                setEditandoDemo(false);
              }}
              demo
            />
          )}
        </Hoja>
      )}
    </Escalonado>
  );
}
