"use client";

import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useSoloLectura } from "@/lib/rutas";
import { useState } from "react";
import { ChipsCuidado } from "@/components/cuidado";
import { IconoTipo } from "@/components/iconos";
import { FormularioRegistro } from "@/components/formulario-registro";
import { useRegistroRapido } from "@/components/registro-rapido";
import { useAvisos } from "@/components/toast";
import { SinMascota } from "@/components/sin-mascota";
import { Aviso } from "@/components/ui/aviso";
import { Aparece, Escalonado } from "@/components/ui/aparece";
import { Boton } from "@/components/ui/boton";
import { useHechoHoy } from "@/components/use-hecho-hoy";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { Hoja } from "@/components/ui/hoja";
import type { PropuestaCuidado } from "@/lib/calendario-vivo";
import { cn } from "@/lib/cn";
import { CATEGORIAS_CUIDADO, crearCuidado, ETIQUETA_CATEGORIA, type CategoriaCuidado, type CuidadoProgramado } from "@/lib/cuidados";
import {
  anioMes,
  describirDias,
  formatearFecha,
  nombreDeMes,
  semanasDelMes,
  sumarDias,
  type FechaISO,
} from "@/lib/fechas";
import { nombreDePais } from "@/lib/paises";
import { PLANTILLA } from "@/lib/plantilla";
import { detalleRegistro, ETIQUETA_TIPO, ordenarRecientes, tituloRegistro, type Registro } from "@/lib/registros";
import { nuevoId } from "@/lib/store/hooks";
import { useVistaMascota } from "@/lib/store/vistas";

const DIAS = ["L", "M", "X", "J", "V", "S", "D"];

const GRUPOS: { id: string; titulo: string; cuando: (p: PropuestaCuidado) => boolean }[] = [
  { id: "pasada", titulo: "Para revisar (pasó la fecha)", cuando: (p) => p.estado === "pasada" },
  { id: "pronto", titulo: "Próximos 30 días", cuando: (p) => p.estado === "hoy" || p.estado === "proxima" },
  { id: "luego", titulo: "Sin fechas pasadas · más adelante", cuando: (p) => p.estado === "lejana" },
  { id: "dia", titulo: "Ese día", cuando: () => true },
];

function FormularioCuidado({
  mascotaId,
  hoy,
  fechaInicial,
  inicial,
  alGuardar,
}: {
  mascotaId: string;
  hoy: FechaISO;
  fechaInicial: FechaISO;
  /** Evento que se está editando: el formulario se abre con sus datos. */
  inicial?: CuidadoProgramado | null;
  alGuardar: (cuidado: Parameters<typeof crearCuidado>[0]) => Record<string, string> | null;
}) {
  const [categoria, setCategoria] = useState<CategoriaCuidado>(inicial?.categoria ?? "visita");
  const [titulo, setTitulo] = useState(inicial && inicial.titulo !== ETIQUETA_CATEGORIA[inicial.categoria] ? inicial.titulo : "");
  const [fecha, setFecha] = useState(inicial?.fecha ?? fechaInicial);
  const [nota, setNota] = useState(inicial?.nota ?? "");
  const [errores, setErrores] = useState<Record<string, string>>({});

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        // «Otros cuidados» necesita un nombre escrito por la persona.
        if (categoria === "otro" && !titulo.trim()) {
          setErrores({ titulo: "Escribe el nombre del cuidado." });
          return;
        }
        setErrores(alGuardar({ mascotaId, categoria, titulo: titulo.trim() || ETIQUETA_CATEGORIA[categoria], fecha, nota }) ?? {});
      }}
    >
      <Selector
        etiqueta="¿Qué cuidado es?"
        value={categoria}
        onChange={(e) => setCategoria(e.target.value as CategoriaCuidado)}
      >
        {CATEGORIAS_CUIDADO.map((c) => (
          <option key={c} value={c}>
            {ETIQUETA_CATEGORIA[c]}
          </option>
        ))}
      </Selector>
      <Campo
        etiqueta={categoria === "otro" ? "Nombre del cuidado" : "Título (opcional)"}
        value={titulo}
        maxLength={60}
        placeholder={categoria === "otro" ? "Ejemplo: baño medicado" : ETIQUETA_CATEGORIA[categoria]}
        error={errores.titulo}
        onChange={(e) => setTitulo(e.target.value)}
      />
      <Campo
        etiqueta="Fecha"
        type="date"
        value={fecha}
        min={hoy}
        error={errores.fecha}
        onChange={(e) => setFecha(e.target.value)}
      />
      <AreaTexto etiqueta="Nota (opcional)" value={nota} maxLength={280} onChange={(e) => setNota(e.target.value)} />
      <Aviso>Peluvet no envía avisos: este cuidado aparecerá en tu calendario y en el inicio.</Aviso>
      <Boton type="submit">{inicial ? "Guardar cambios" : "Programar cuidado"}</Boton>
    </form>
  );
}

function FilaCuidado({
  p,
  alEliminar,
  alEditar,
  alHecho,
  alAnotarPeso,
}: {
  p: PropuestaCuidado;
  alEliminar: (id: string) => void;
  alEditar?: (id: string) => void;
  alHecho: (p: PropuestaCuidado) => void;
  alAnotarPeso: () => void;
}) {
  const [confirmandoQuitar, setConfirmandoQuitar] = useState(false);
  const soloLectura = useSoloLectura();
  return (
    <li className="rounded-tarjeta border border-linea bg-papel p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-control bg-hundido text-naranja">
          <IconoTipo tipo={p.categoria} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-cuerpo font-black">{p.titulo}</h3>
          <p className="text-cuerpo font-bold">
            {describirDias(p.diasRestantes)} · {formatearFecha(p.fecha)}
          </p>
        </div>
      </div>
      {p.detalle && <p className="mt-2 text-cuerpo text-suave-texto">{p.detalle}</p>}
      <div className="mt-3">
        <ChipsCuidado propuesta={p} />
      </div>
      {p.orientativo && <p className="mt-2 text-cuerpo font-bold text-aviso">{PLANTILLA.textos.avisoOrientativo}</p>}
      {!soloLectura && (
      <div className="mt-3 flex flex-wrap gap-2">
        {p.categoria === "peso" ? (
          <Boton variante="secundario" className="min-h-11 px-4 text-cuerpo" onClick={alAnotarPeso}>
            Anotar su peso
          </Boton>
        ) : p.categoria !== "medicamento" ? (
          <Boton variante="secundario" className="min-h-11 px-4 text-cuerpo" onClick={() => alHecho(p)}>
            <Check aria-hidden className="size-4" />
            Hecho hoy
          </Boton>
        ) : null}
        {p.cuidadoId && alEditar && (
          <button
            type="button"
            aria-label={`Editar ${p.titulo}`}
            onClick={() => alEditar(p.cuidadoId as string)}
            className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-cuerpo font-black text-tinta"
          >
            <Pencil aria-hidden className="size-4" />
            Editar
          </button>
        )}
        {p.cuidadoId && (
          <button
            type="button"
            onClick={() => setConfirmandoQuitar(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-cuerpo font-black text-error"
          >
            <Trash2 aria-hidden className="size-4" />
            Quitar
          </button>
        )}
      </div>
      )}
      {p.cuidadoId && (
        <Hoja
          abierta={confirmandoQuitar}
          titulo="¿Quitar este cuidado?"
          alCerrar={() => setConfirmandoQuitar(false)}
        >
          <p className="text-cuerpo text-suave-texto">
            El cuidado dejará de aparecer en tu agenda. Esta acción no se puede deshacer.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Boton
              onClick={() => {
                setConfirmandoQuitar(false);
                alEliminar(p.cuidadoId as string);
              }}
            >
              Sí, quitar
            </Boton>
            <Boton variante="secundario" onClick={() => setConfirmandoQuitar(false)}>
              Conservar cuidado
            </Boton>
          </div>
        </Hoja>
      )}
    </li>
  );
}

/** Registros guardados en la fecha elegida (peso, visitas, observaciones y demás), separados de los cuidados programados. */
function RegistrosDelDia({ registros }: { registros: Registro[] }) {
  return (
    <section aria-label="Registros de este día" className="flex flex-col gap-3">
      <h3 className="text-cuerpo font-black text-suave-texto">Registros guardados</h3>
      <ul className="flex flex-col gap-3">
        {registros.map((r) => (
          <li key={r.id} className="flex items-start gap-3 rounded-tarjeta border border-linea bg-papel p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-control bg-hundido text-turquesa-texto">
              <IconoTipo tipo={r.tipo} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-etiqueta font-black tracking-wider text-suave-texto">{ETIQUETA_TIPO[r.tipo].toUpperCase()}</p>
              <p className="text-cuerpo font-black">{tituloRegistro(r)}</p>
              {detalleRegistro(r) && <p className="text-cuerpo text-suave-texto">{detalleRegistro(r)}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Calendario() {
  const { mascota, hoy, calendario, registros, estado, despachar } = useVistaMascota();
  const { mostrar } = useAvisos();
  const [editandoRegistro, setEditandoRegistro] = useState<Registro | null>(null);
  const [borrandoRegistro, setBorrandoRegistro] = useState<Registro | null>(null);
  const [editandoCuidado, setEditandoCuidado] = useState<CuidadoProgramado | null>(null);
  const soloLectura = useSoloLectura();
  const hechoHoy = useHechoHoy();
  const { abrir } = useRegistroRapido();
  const [visible, setVisible] = useState<{ anio: number; mes: number } | null>(null);
  const [dia, setDia] = useState<FechaISO | null>(null);
  const [programando, setProgramando] = useState(false);

  if (!mascota || !calendario) return <SinMascota />;

  const { anio, mes } = visible ?? anioMes(hoy);
  const semanas = semanasDelMes(anio, mes);
  const porFecha = new Map<FechaISO, PropuestaCuidado[]>();
  for (const p of calendario.propuestas) porFecha.set(p.fecha, [...(porFecha.get(p.fecha) ?? []), p]);
  const porRegistroFecha = new Map<FechaISO, Registro[]>();
  for (const r of registros) porRegistroFecha.set(r.fecha, [...(porRegistroFecha.get(r.fecha) ?? []), r]);

  const lista = dia ? (porFecha.get(dia) ?? []) : calendario.propuestas;
  // Eventos que programó la persona, separados de las sugerencias orientativas de Peluvet.
  const misEventos = lista.filter((p) => p.cuidadoId);
  const sugerencias = lista.filter((p) => !p.cuidadoId);
  const registrosDia = dia ? (porRegistroFecha.get(dia) ?? []) : [];
  const moverMes = (delta: number) => {
    const d = new Date(Date.UTC(anio, mes - 1 + delta, 1));
    setVisible({ anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1 });
    setDia(null);
  };
  const cal = calendario.calendarioPais;

  return (
    <Escalonado className="flex flex-col gap-6">
      <Aparece className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-etiqueta font-black tracking-wider text-suave-texto">CALENDARIO VIVO</p>
            <h1 className="text-display font-black tracking-tight">Cuidados de {mascota.nombre}</h1>
          </div>
        </div>
        <Aviso tono="aviso">
          {PLANTILLA.textos.avisoOrientativo}{" "}
          {cal
            ? `Calendario de ${nombreDePais(mascota.pais)} cargado por quien administra la app; revisa sus fuentes: ${cal.fuentes.map((f) => f.nombre).join(", ")}.`
            : PLANTILLA.textos.avisoCalendarioGenerico}
        </Aviso>
      </Aparece>

      <Aparece className="rounded-tarjeta border border-linea bg-papel p-4">
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            aria-label="Mes anterior"
            onClick={() => moverMes(-1)}
            className="grid size-11 place-items-center rounded-control bg-hundido"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <h2 className="text-cuerpo font-black" aria-live="polite">
            {nombreDeMes(anio, mes)}
          </h2>
          <button
            type="button"
            aria-label="Mes siguiente"
            onClick={() => moverMes(1)}
            className="grid size-11 place-items-center rounded-control bg-hundido"
          >
            <ChevronRight aria-hidden className="size-5" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-etiqueta font-black text-suave-texto" aria-hidden>
          {DIAS.map((d) => (
            <span key={d} className="py-1">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {semanas.flat().map(({ fecha, delMes }) => {
            const cuidados = porFecha.get(fecha) ?? [];
            const registrosEnFecha = porRegistroFecha.get(fecha) ?? [];
            const esHoy = fecha === hoy;
            const elegido = fecha === dia;
            return (
              <button
                key={fecha}
                type="button"
                aria-pressed={elegido}
                aria-label={`${formatearFecha(fecha)}${esHoy ? ", hoy" : ""}${cuidados.length ? `, ${cuidados.length} cuidado${cuidados.length > 1 ? "s" : ""}` : ""}${registrosEnFecha.length ? `, ${registrosEnFecha.length} registro${registrosEnFecha.length > 1 ? "s" : ""}` : ""}`}
                onClick={() => setDia(elegido ? null : fecha)}
                className={cn(
                  "relative grid aspect-square min-h-11 place-items-center rounded-control text-cuerpo font-bold transition-colors duration-200",
                  !delMes && "font-normal text-suave-texto",
                  esHoy && !elegido && "bg-hundido font-black ring-2 ring-naranja",
                  elegido && "bg-naranja font-black text-tinta",
                )}
              >
                {Number(fecha.slice(8))}
                {cuidados.length + registrosEnFecha.length > 0 && (
                  <span
                    aria-hidden
                    className={cn("absolute bottom-1 size-1.5 rounded-full", elegido ? "bg-tinta" : "bg-naranja-hondo")}
                  />
                )}
              </button>
            );
          })}
        </div>
      </Aparece>

      <Aparece className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-titulo font-black">{dia ? formatearFecha(dia, "corta") : "Próximos cuidados"}</h2>
          {!soloLectura && (
            <Boton variante="secundario" className="min-h-11 px-4 text-cuerpo" onClick={() => setProgramando(true)}>
              <Plus aria-hidden className="size-4" />
              Programar
            </Boton>
          )}
        </div>
        {dia && registrosDia.length === 0 && lista.length === 0 ? (
          <p className="rounded-tarjeta bg-hundido p-4 text-cuerpo text-suave-texto">
            No hay registros ni cuidados ese día.{" "}
            <button type="button" onClick={() => setDia(null)} className="font-black text-tinta underline underline-offset-4">
              Ver todos
            </button>
          </p>
        ) : null}
        {dia && registrosDia.length > 0 && <RegistrosDelDia registros={registrosDia} />}
        {!dia && lista.length === 0 && (
          <p className="rounded-tarjeta bg-hundido p-4 text-cuerpo text-suave-texto">Aún no hay cuidados propuestos.</p>
        )}
        {dia && lista.length === 0 && registrosDia.length > 0 && (
          <p className="text-cuerpo text-suave-texto">No hay cuidados programados ese día.</p>
        )}
        {misEventos.length > 0 && (
          <section aria-label="Mis eventos" className="flex flex-col gap-3">
            <h3 className="text-cuerpo font-black text-suave-texto">Mis eventos</h3>
            <ul className="flex flex-col gap-3">
              {misEventos.map((p) => (
                <FilaCuidado
                  key={p.id}
                  p={p}
                  alEliminar={(id) => despachar({ tipo: "cuidado/eliminar", id })}
                  alEditar={(id) => {
                    const c = estado.cuidados.find((x) => x.id === id);
                    if (c) setEditandoCuidado(c);
                  }}
                  alHecho={hechoHoy}
                  alAnotarPeso={() => abrir({ tipo: "peso" })}
                />
              ))}
            </ul>
          </section>
        )}
        {sugerencias.length > 0 && !dia && <h3 className="text-cuerpo font-black text-suave-texto">Sugerencias orientativas de Peluvet</h3>}
        {lista.length > 0 && (
          <>
            {dia && <h3 className="text-cuerpo font-black text-suave-texto">Cuidados programados</h3>}
          <div className="flex flex-col gap-6">
            {GRUPOS.map((g) => {
              // Sin día elegido, el grupo «Ese día» (que acepta todo) no se muestra: evita repetir la lista entera.
              const items = sugerencias.filter((p) => (dia ? g.id === "dia" : g.id !== "dia" && g.cuando(p)));
              if (items.length === 0) return null;
              return (
                <section key={g.id} aria-label={g.titulo} className="flex flex-col gap-3">
                  {!dia && <h3 className="text-cuerpo font-black text-suave-texto">{g.titulo}</h3>}
                  <ul className="flex flex-col gap-3">
                    {items.map((p) => (
                      <FilaCuidado
                        key={p.id}
                        p={p}
                        alEliminar={(id) => despachar({ tipo: "cuidado/eliminar", id })}
                        alHecho={hechoHoy}
                        alAnotarPeso={() => abrir({ tipo: "peso" })}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          </>
        )}
      </Aparece>

      <Aparece className="flex flex-col gap-3">
        <h2 className="text-titulo font-black">Mis registros</h2>
        {ordenarRecientes(registros).filter((r) => r.tipo !== "actividad").length === 0 ? (
          <p className="rounded-tarjeta bg-hundido p-4 text-cuerpo text-suave-texto">
            Todavía no hay registros. Las vacunas, desparasitaciones y visitas que agregues aparecerán aquí.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {ordenarRecientes(registros)
              .filter((r) => r.tipo !== "actividad")
              .map((r) => (
                <li key={r.id} className="flex items-start gap-3 rounded-tarjeta border border-linea bg-papel p-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-control bg-hundido text-turquesa-texto">
                    <IconoTipo tipo={r.tipo} className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-etiqueta font-black tracking-wider text-suave-texto">
                      {ETIQUETA_TIPO[r.tipo].toUpperCase()} · {formatearFecha(r.fecha, "corta")}
                    </p>
                    <p className="break-words text-cuerpo font-black">{tituloRegistro(r)}</p>
                    {detalleRegistro(r) && <p className="text-cuerpo text-suave-texto">{detalleRegistro(r)}</p>}
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      aria-label={`Editar ${ETIQUETA_TIPO[r.tipo].toLowerCase()} del ${formatearFecha(r.fecha, "corta")}`}
                      onClick={() => setEditandoRegistro(r)}
                      className="grid size-11 place-items-center rounded-control text-suave-texto"
                    >
                      <Pencil aria-hidden className="size-5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Eliminar ${ETIQUETA_TIPO[r.tipo].toLowerCase()} del ${formatearFecha(r.fecha, "corta")}`}
                      onClick={() => setBorrandoRegistro(r)}
                      className="grid size-11 place-items-center rounded-control text-error"
                    >
                      <Trash2 aria-hidden className="size-5" />
                    </button>
                  </div>
                </li>
              ))}
          </ul>
        )}
      </Aparece>

      <Hoja abierta={borrandoRegistro !== null} titulo="¿Borrar este registro?" alCerrar={() => setBorrandoRegistro(null)}>
        <p className="text-cuerpo text-suave-texto">Se quitará de tu carnet. Puedes deshacerlo durante unos segundos.</p>
        <div className="mt-6 flex flex-col gap-3">
          <Boton
            variante="peligro"
            onClick={() => {
              const r = borrandoRegistro;
              if (!r) return;
              despachar({ tipo: "registro/eliminar", id: r.id });
              mostrar(`Eliminamos «${ETIQUETA_TIPO[r.tipo]}» del ${formatearFecha(r.fecha, "corta")}.`, {
                etiqueta: "Deshacer",
                alHacer: () => despachar({ tipo: "registro/agregar", registro: r }),
              });
              setBorrandoRegistro(null);
            }}
          >
            Sí, borrar
          </Boton>
          <Boton variante="secundario" onClick={() => setBorrandoRegistro(null)}>
            Cancelar
          </Boton>
        </div>
      </Hoja>

      <Hoja abierta={editandoRegistro !== null} titulo="Corregir registro" alCerrar={() => setEditandoRegistro(null)}>
        {editandoRegistro && (
          <FormularioRegistro key={editandoRegistro.id} editar={editandoRegistro} enHoja alTerminar={() => setEditandoRegistro(null)} />
        )}
      </Hoja>

      <Hoja abierta={editandoCuidado !== null} titulo="Editar evento" alCerrar={() => setEditandoCuidado(null)}>
        {editandoCuidado && (
          <FormularioCuidado
            mascotaId={mascota.id}
            hoy={hoy}
            fechaInicial={editandoCuidado.fecha}
            inicial={editandoCuidado}
            alGuardar={(datos) => {
              const r = crearCuidado(datos, { id: editandoCuidado.id, hoy });
              if (!r.ok) return r.errores;
              despachar({ tipo: "cuidado/editar", id: editandoCuidado.id, cambios: { categoria: r.cuidado.categoria, titulo: r.cuidado.titulo, fecha: r.cuidado.fecha, nota: r.cuidado.nota } });
              setEditandoCuidado(null);
              return null;
            }}
          />
        )}
      </Hoja>

      <Hoja abierta={programando} titulo={`Programar para ${mascota.nombre}`} alCerrar={() => setProgramando(false)}>
        <FormularioCuidado
          mascotaId={mascota.id}
          hoy={hoy}
          fechaInicial={dia && dia >= hoy ? dia : sumarDias(hoy, 7)}
          alGuardar={(datos) => {
            const r = crearCuidado(datos, { id: nuevoId("c"), hoy });
            if (!r.ok) return r.errores;
            despachar({ tipo: "cuidado/programar", cuidado: r.cuidado });
            setProgramando(false);
            return null;
          }}
        />
      </Hoja>
    </Escalonado>
  );
}
