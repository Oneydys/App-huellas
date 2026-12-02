"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { reducirFoto } from "@/lib/foto";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { MascotaAvatar } from "@/components/ui/mascota-avatar";
import { cn } from "@/lib/cn";
import { dijeDe, objetivoDe, mascotaSchema, PRIORIDADES, ETIQUETA_PRIORIDAD, ETIQUETA_SEXO, SEXOS, type Mascota, type Prioridad, type Sexo } from "@/lib/mascota";
import { PAISES, type CodigoPais } from "@/lib/paises";
import { crearRegistro, parsearKg } from "@/lib/registros";
import { personajesDe, type Especie, type IdPersonaje } from "@/lib/personajes";
import type { Accion } from "@/lib/store/reductor";
import { nuevoId } from "@/lib/store/hooks";

export function FormularioEdicion({
  mascota,
  hoy,
  pesoAnterior,
  alGuardar,
  demo = false,
}: {
  mascota: Mascota;
  hoy: string;
  pesoAnterior: number | undefined;
  alGuardar: (cambios: Mascota, pesoNuevo: number | undefined) => void;
  /** Demostración: los cambios son temporales y solo muestran el personaje de la mascota. */
  demo?: boolean;
}) {
  // Peso actual en kg. Si cambia, se guarda como una medición nueva: las anteriores no se tocan.
  const [peso, setPeso] = useState(pesoAnterior === undefined ? "" : String(pesoAnterior).replace(".", ","));
  const [nombre, setNombre] = useState(mascota.nombre);
  const [raza, setRaza] = useState(mascota.raza);
  // Sin dije propio (datos anteriores) se muestra el que ya se ve en el carnet, para no cambiarlo sin querer.
  const [dije, setDije] = useState(dijeDe(mascota));
  // Sin objetivo propio, el campo queda vacío y no se guarda: el valor de 30 minutos solo es el de referencia.
  const [objetivo, setObjetivo] = useState(mascota.objetivoMinutos === undefined ? "" : String(mascota.objetivoMinutos));
  const [pais, setPais] = useState<CodigoPais>(mascota.pais);
  const [nacimiento, setNacimiento] = useState(mascota.nacimiento);
  const [aproximada, setAproximada] = useState(mascota.nacimientoAproximado);
  const [especie, setEspecie] = useState<Especie>(mascota.especie);
  // "" = Sin especificar: el tutor debe elegirlo; nunca se asigna solo.
  const [sexo, setSexo] = useState<Sexo | "">(mascota.sexo ?? "");
  const [prioridad, setPrioridad] = useState<Prioridad>(mascota.prioridad);
  const [personaje, setPersonaje] = useState<IdPersonaje>(mascota.personaje);
  const [foto, setFoto] = useState<string | undefined>(mascota.foto);
  const [errorFoto, setErrorFoto] = useState("");
  const entradaFoto = useRef<HTMLInputElement>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const candidata = {
      ...mascota,
      nombre,
      raza,
      // Si el dije no se tocó y la mascota no tiene dije propio, no se escribe el del personaje: se conserva tal cual.
      dije: mascota.dije === undefined && dije === dijeDe(mascota) ? undefined : dije,
      objetivoMinutos: objetivo.trim() ? Number(objetivo) : undefined,
      pais,
      nacimiento,
      nacimientoAproximado: aproximada,
      prioridad,
      especie,
      sexo: sexo || undefined,
      personaje,
      foto,
    };
    const r = mascotaSchema.safeParse(candidata);
    if (!r.success) {
      const errs: Record<string, string> = {};
      for (const i of r.error.issues) errs[String(i.path[0])] ??= i.message;
      return setErrores(errs);
    }
    if (r.data.nacimiento > hoy) return setErrores({ nacimiento: "La fecha de nacimiento no puede ser futura." });
    const kg = parsearKg(peso);
    if (Number.isNaN(kg)) return setErrores({ peso: "Escribe el peso en kilogramos, por ejemplo 4,5." });
    if (kg !== undefined) {
      const verificado = crearRegistro({ mascotaId: mascota.id, tipo: "peso", fecha: hoy, kg }, { id: "verificar", hoy });
      if (!verificado.ok) return setErrores({ peso: verificado.errores.kg ?? "Revisa el peso." });
    }
    alGuardar(r.data, kg !== undefined && kg !== pesoAnterior ? kg : undefined);
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      <fieldset className="flex min-w-0 flex-col gap-4 border-0 p-0">
      {demo && (
        <Aviso tono="info">
          Demostración: los cambios son temporales. Se pierden al recargar la página y no modifican tus mascotas reales.
        </Aviso>
      )}
      <section className="flex flex-col items-center gap-3">
        <div className="relative">
          <span className={cn("grid size-28 place-items-center overflow-hidden border-4 border-naranja bg-turquesa/20", foto ? "rounded-2xl" : "rounded-full")}>
            <MascotaAvatar personaje={personaje} foto={foto} tamano={foto ? 112 : 104} />
          </span>
          <button
            type="button"
            onClick={() => entradaFoto.current?.click()}
            aria-label={foto ? "Cambiar la foto" : "Agregar una foto"}
            className="absolute -bottom-1 -right-1 grid size-11 place-items-center rounded-full bg-tinta text-papel shadow-calida"
          >
            <Camera aria-hidden className="size-5" />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Boton variante="secundario" className="min-h-11 px-4 text-cuerpo" onClick={() => entradaFoto.current?.click()}>
            {foto ? "Cambiar foto" : "Agregar foto"}
          </Boton>
          {foto && (
            <Boton variante="fantasma" className="min-h-11 px-3 text-cuerpo" onClick={() => setFoto(undefined)}>
              Quitar
            </Boton>
          )}
        </div>
        {foto && (
          <p className="text-center text-etiqueta font-bold text-suave-texto">
            Tiene foto: el carnet muestra su foto y no el personaje.
          </p>
        )}
        <input
          ref={entradaFoto}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            const r = await reducirFoto(f);
            if (r.ok) {
              setFoto(r.foto);
              setErrorFoto("");
            } else setErrorFoto(r.error);
          }}
        />
      </section>
      <Selector
        etiqueta="Especie"
        value={especie}
        onChange={(e) => {
          // Al cambiar de especie, el personaje pasa al primero de la nueva especie.
          const nueva = e.target.value as Especie;
          setEspecie(nueva);
          setPersonaje(personajesDe(nueva)[0].id);
        }}
      >
        <option value="perro">Perro</option>
        <option value="gato">Gato</option>
      </Selector>
      <Selector etiqueta="Sexo" value={sexo} onChange={(e) => setSexo(e.target.value as Sexo | "")}>
        <option value="">Sin especificar</option>
        {SEXOS.map((s) => (
          <option key={s} value={s}>
            {ETIQUETA_SEXO[s]}
          </option>
        ))}
      </Selector>
      {(errorFoto || errores.foto) && (
        <p role="alert" className="text-cuerpo font-bold text-error">
          {errorFoto || errores.foto}
        </p>
      )}
      <Campo etiqueta="Nombre" value={nombre} maxLength={24} error={errores.nombre} onChange={(e) => setNombre(e.target.value)} />
      <Campo etiqueta="Raza o tipo" value={raza} maxLength={40} error={errores.raza} onChange={(e) => setRaza(e.target.value)} />
      <Campo
        etiqueta="Dije (opcional)"
        value={dije}
        maxLength={40}
        error={errores.dije}
        ayuda="Si no lleva dije, déjalo vacío y el carnet no lo mostrará."
        onChange={(e) => setDije(e.target.value)}
      />
      <Selector etiqueta="País" value={pais} onChange={(e) => setPais(e.target.value as CodigoPais)}>
        {PAISES.map((p) => (
          <option key={p.codigo} value={p.codigo}>
            {p.nombre}
          </option>
        ))}
      </Selector>
      <Campo
        etiqueta="Peso actual (kg, opcional)"
        value={peso}
        inputMode="decimal"
        maxLength={8}
        autoComplete="off"
        placeholder="Ejemplo: 4,5"
        error={errores.peso}
        ayuda="Si lo cambias, se guarda como una medición nueva con la fecha de hoy. Las anteriores se conservan."
        onChange={(e) => setPeso(e.target.value)}
      />
      <Campo
        etiqueta="Fecha de nacimiento"
        type="date"
        value={nacimiento}
        max={hoy}
        error={errores.nacimiento}
        onChange={(e) => setNacimiento(e.target.value)}
      />
      <label className="flex min-h-11 items-center gap-3 text-cuerpo font-bold">
        <input type="checkbox" checked={aproximada} onChange={(e) => setAproximada(e.target.checked)} className="size-5 accent-tinta" />
        Es una fecha aproximada
      </label>
      {!demo && (
        <>
          <Campo
            etiqueta="Objetivo diario de actividad (minutos, opcional)"
            value={objetivo}
            placeholder={String(objetivoDe({ objetivoMinutos: undefined }))}
            inputMode="numeric"
            maxLength={3}
            error={errores.objetivoMinutos}
            ayuda="Es una referencia configurable que tú eliges, no una recomendación veterinaria ni una obligación. Si lo dejas vacío, usamos 30 minutos."
            onChange={(e) => setObjetivo(e.target.value)}
          />
          <Selector etiqueta="Cuidado prioritario" value={prioridad} onChange={(e) => setPrioridad(e.target.value as Prioridad)}>
            {PRIORIDADES.map((p) => (
              <option key={p} value={p}>
                {ETIQUETA_PRIORIDAD[p]}
              </option>
            ))}
          </Selector>
        </>
      )}
      <Boton type="submit">Guardar cambios</Boton>
      </fieldset>
    </form>
  );
}

/** Guarda los datos de la mascota (y, si cambió, una medición nueva de peso). La usan Mis mascotas y la demostración. */
export function aplicarEdicionMascota(
  despachar: (accion: Accion) => void,
  hoy: string,
  m: Mascota,
  pesoNuevo: number | undefined,
) {
  despachar({
    tipo: "mascota/editar",
    id: m.id,
    cambios: {
      nombre: m.nombre,
      especie: m.especie,
      sexo: m.sexo,
      raza: m.raza,
      dije: m.dije,
          pais: m.pais,
      nacimiento: m.nacimiento,
      nacimientoAproximado: m.nacimientoAproximado,
      objetivoMinutos: m.objetivoMinutos,
      prioridad: m.prioridad,
      personaje: m.personaje,
      foto: m.foto,
    },
  });
  if (pesoNuevo !== undefined) {
    const medicion = crearRegistro({ mascotaId: m.id, tipo: "peso", fecha: hoy, kg: pesoNuevo }, { id: nuevoId("r"), hoy });
    if (medicion.ok) despachar({ tipo: "registro/agregar", registro: medicion.registro });
  }
}
