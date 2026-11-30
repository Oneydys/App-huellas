"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SinMascota } from "@/components/sin-mascota";
import { Aviso } from "@/components/ui/aviso";
import { Aparece, Escalonado } from "@/components/ui/aparece";
import { Boton, BotonLink } from "@/components/ui/boton";
import { Chip } from "@/components/ui/chip";
import { Hoja } from "@/components/ui/hoja";
import { MascotaAvatar } from "@/components/ui/mascota-avatar";
import { cn } from "@/lib/cn";
import { describirEdad, razaOMestizo, type Mascota } from "@/lib/mascota";
import { crearRegistro, pesoActual } from "@/lib/registros";
import { ETIQUETA_ESPECIE } from "@/lib/personajes";
import { limiteDeMascotas } from "@/lib/plantilla";
import { planVigente, puedeAgregarMascota } from "@/lib/store/selectores";
import { nuevoId, useHuellas } from "@/lib/store/hooks";
import { useBaseDelPanel } from "@/lib/rutas";
import { FormularioEdicion } from "@/components/formulario-edicion-mascota";

export default function Mascotas() {
  const base = useBaseDelPanel();
  const router = useRouter();
  const { estado, hoy, despachar } = useHuellas();
  const [editando, setEditando] = useState<Mascota | null>(null);
  const [borrando, setBorrando] = useState<Mascota | null>(null);
  const [limite, setLimite] = useState(false);

  // Desde Inicio se llega con ?editar=<id>: abre directamente el formulario de esa mascota.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("editar");
    if (!id) return;
    const mascotaAEditar = estado.mascotas.find((m) => m.id === id);
    // Sincronización única al entrar desde el enlace de Inicio: no se repite porque depende solo de la URL.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (mascotaAEditar) setEditando(mascotaAEditar);
    window.history.replaceState(null, "", window.location.pathname);
  }, [estado.mascotas]);

  if (estado.mascotas.length === 0) return <SinMascota />;
  const maximo = limiteDeMascotas(planVigente(estado, hoy));

  return (
    <Escalonado className="flex flex-col gap-6">
      <Aparece className="flex items-start justify-between gap-3">
        <div>
          <p className="text-etiqueta font-black tracking-wider text-suave-texto">MASCOTAS</p>
          <h1 className="text-display font-black tracking-tight">Tu familia</h1>
        </div>
      </Aparece>

      <Aparece className="flex flex-col gap-3">
        {estado.mascotas.map((m) => {
          const activa = m.id === estado.mascotaActivaId;
          return (
            <article key={m.id} className={cn("rounded-tarjeta border-2 bg-papel p-4", activa ? "border-naranja" : "border-linea")}>
              <div className="flex items-center gap-4">
                <span className="grid size-20 shrink-0 place-items-center rounded-tarjeta bg-hundido">
                  <MascotaAvatar personaje={m.personaje} foto={m.foto} tamano={m.foto ? 80 : 72} className={m.foto ? "" : undefined} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-titulo font-black">{m.nombre}</h2>
                  <p className="text-cuerpo text-suave-texto">
                    {ETIQUETA_ESPECIE[m.especie]} · {razaOMestizo(m)} · {describirEdad(m, hoy)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {activa && <Chip tono="naranja">Activa</Chip>}
                    {m.origen === "demo" && <Chip>DEMO</Chip>}
                  </div>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Boton
                  className="min-h-11 flex-1 px-4 text-cuerpo"
                  onClick={() => {
                    despachar({ tipo: "mascota/activar", id: m.id });
                    router.push(`${base}/carnet`);
                  }}
                >
                  Ver carnet
                </Boton>
                <button
                  type="button"
                  aria-label={`Editar a ${m.nombre}`}
                  onClick={() => setEditando(m)}
                  className="grid size-11 place-items-center rounded-control bg-hundido"
                >
                  <Pencil aria-hidden className="size-5" />
                </button>
                <button
                  type="button"
                  aria-label={`Eliminar a ${m.nombre}`}
                  onClick={() => setBorrando(m)}
                  className="grid size-11 place-items-center rounded-control bg-hundido text-error"
                >
                  <Trash2 aria-hidden className="size-5" />
                </button>
              </div>
            </article>
          );
        })}
      </Aparece>

      <Aparece>
        {puedeAgregarMascota(estado, hoy) ? (
          <BotonLink href={`${base}/mascotas/nueva`} variante="secundario">
            <Plus aria-hidden className="size-5" />
            Agregar otra mascota
          </BotonLink>
        ) : (
          <Boton variante="secundario" onClick={() => setLimite(true)}>
            <Plus aria-hidden className="size-5" />
            Agregar otra mascota
          </Boton>
        )}
      </Aparece>

      <Hoja abierta={editando !== null} titulo={`Editar a ${editando?.nombre ?? ""}`} alCerrar={() => setEditando(null)}>
        {editando && (
          <FormularioEdicion
            mascota={editando}
            hoy={hoy}
            pesoAnterior={pesoActual(estado.registros, editando.id)?.kg}
            alGuardar={(m, pesoNuevo) => {
              despachar({
                tipo: "mascota/editar",
                id: m.id,
                cambios: {
                  nombre: m.nombre,
                  especie: m.especie,
                  raza: m.raza,
                  dije: m.dije,
                  objetivoMinutos: m.objetivoMinutos,
                  pais: m.pais,
                  nacimiento: m.nacimiento,
                  nacimientoAproximado: m.nacimientoAproximado,
                  prioridad: m.prioridad,
                  personaje: m.personaje,
                  foto: m.foto,
                },
              });
              if (pesoNuevo !== undefined) {
                const medicion = crearRegistro({ mascotaId: m.id, tipo: "peso", fecha: hoy, kg: pesoNuevo }, { id: nuevoId("r"), hoy });
                if (medicion.ok) despachar({ tipo: "registro/agregar", registro: medicion.registro });
              }
              setEditando(null);
            }}
          />
        )}
      </Hoja>

      <Hoja abierta={borrando !== null} titulo={`¿Eliminar a ${borrando?.nombre ?? ""}?`} alCerrar={() => setBorrando(null)}>
        <p className="text-cuerpo text-suave-texto">
          Se borran su carnet, sus registros y sus cuidados programados de este dispositivo. No se puede deshacer. Si quieres conservarlos,
          descarga tus datos desde Perfil antes.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Boton
            variante="peligro"
            onClick={() => {
              if (borrando) despachar({ tipo: "mascota/eliminar", id: borrando.id });
              setBorrando(null);
            }}
          >
            Eliminar mascota
          </Boton>
          <Boton variante="secundario" onClick={() => setBorrando(null)}>
            Cancelar
          </Boton>
        </div>
      </Hoja>

      <Hoja abierta={limite} titulo="Llegaste al límite de tu plan" alCerrar={() => setLimite(false)}>
        <Aviso tono="aviso">
          Tu plan permite {maximo} {maximo === 1 ? "mascota propia" : "mascotas propias"}. Tus datos siguen disponibles; solo no se pueden
          agregar más.
        </Aviso>
        <div className="mt-6 flex flex-col gap-3">
          <BotonLink href="/paywall">Ver planes</BotonLink>
          <Boton variante="secundario" onClick={() => setLimite(false)}>
            Cerrar
          </Boton>
        </div>
      </Hoja>
    </Escalonado>
  );
}
