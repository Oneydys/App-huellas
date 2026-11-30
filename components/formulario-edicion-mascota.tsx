"use client";

import { useRef, useState } from "react";
import { reducirFoto } from "@/lib/foto";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { MascotaAvatar } from "@/components/ui/mascota-avatar";
import { cn } from "@/lib/cn";
import { dijeDe, objetivoDe, mascotaSchema, PRIORIDADES, ETIQUETA_PRIORIDAD, type Mascota, type Prioridad } from "@/lib/mascota";
import { PAISES, type CodigoPais } from "@/lib/paises";
import { crearRegistro, parsearKg } from "@/lib/registros";
import { personajesDe, type Especie, type IdPersonaje } from "@/lib/personajes";

export function FormularioEdicion({
  mascota,
  hoy,
  pesoAnterior,
  alGuardar,
  soloLectura = false,
}: {
  mascota: Mascota;
  hoy: string;
  pesoAnterior: number | undefined;
  alGuardar: (cambios: Mascota, pesoNuevo: number | undefined) => void;
  /** Demostración: el formulario se ve completo, pero no guarda nada. */
  soloLectura?: boolean;
}) {
  // Peso actual en kg. Si cambia, se guarda como una medición nueva: las anteriores no se tocan.
  const [peso, setPeso] = useState(pesoAnterior === undefined ? "" : String(pesoAnterior).replace(".", ","));
  const [nombre, setNombre] = useState(mascota.nombre);
  const [raza, setRaza] = useState(mascota.raza);
  // Sin dije propio (datos anteriores) se muestra el que ya se ve en el carnet, para no cambiarlo sin querer.
  const [dije, setDije] = useState(dijeDe(mascota));
  const [objetivo, setObjetivo] = useState(String(objetivoDe(mascota)));
  const [pais, setPais] = useState<CodigoPais>(mascota.pais);
  const [nacimiento, setNacimiento] = useState(mascota.nacimiento);
  const [aproximada, setAproximada] = useState(mascota.nacimientoAproximado);
  const [prioridad, setPrioridad] = useState<Prioridad>(mascota.prioridad);
  const [especie, setEspecie] = useState<Especie>(mascota.especie);
  const [personaje, setPersonaje] = useState<IdPersonaje>(mascota.personaje);
  const [foto, setFoto] = useState<string | undefined>(mascota.foto);
  const [errorFoto, setErrorFoto] = useState("");
  const entradaFoto = useRef<HTMLInputElement>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (soloLectura) return;
    const candidata = {
      ...mascota,
      nombre,
      raza,
      dije,
      objetivoMinutos: objetivo.trim() ? Number(objetivo) : undefined,
      pais,
      nacimiento,
      nacimientoAproximado: aproximada,
      prioridad,
      especie,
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
      <fieldset disabled={soloLectura} className="flex min-w-0 flex-col gap-4 border-0 p-0">
      {soloLectura && <Aviso tono="info">Demostración: estos datos no se guardan. Para tener el carnet de tu mascota, elige un plan.</Aviso>}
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
      <div role="group" aria-label="Personaje" className="flex gap-2">
        {personajesDe(especie).map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={personaje === p.id}
            aria-label={`${p.nombre}, dije ${p.dije}`}
            onClick={() => setPersonaje(p.id)}
            className={cn(
              "grid size-20 place-items-center rounded-tarjeta border-2 bg-hundido",
              personaje === p.id ? "border-naranja" : "border-transparent",
            )}
          >
            <MascotaAvatar personaje={p.id} tamano={64} />
          </button>
        ))}
      </div>
      {foto && (
        <p className="-mt-2 text-etiqueta font-bold text-suave-texto">
          Tiene foto: el carnet muestra su foto y no el personaje. Quita la foto para ver el personaje de arriba.
        </p>
      )}
      <div className="flex items-center gap-3">
        <span className={cn("grid size-16 shrink-0 place-items-center overflow-hidden bg-hundido", foto ? "rounded-2xl" : "rounded-full")}>
          <MascotaAvatar personaje={personaje} foto={foto} tamano={foto ? 64 : 56} />
        </span>
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" className="min-h-11 px-4 text-cuerpo" onClick={() => entradaFoto.current?.click()}>
            {foto ? "Cambiar foto" : "Agregar foto"}
          </Boton>
          {foto && (
            <Boton variante="fantasma" className="min-h-11 px-3 text-cuerpo" onClick={() => setFoto(undefined)}>
              Quitar
            </Boton>
          )}
        </div>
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
      </div>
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
      <Campo
        etiqueta="Objetivo diario de actividad (minutos, opcional)"
        value={objetivo}
        inputMode="numeric"
        maxLength={3}
        error={errores.objetivoMinutos}
        ayuda="Es una referencia configurable que tú eliges, no una recomendación veterinaria ni una obligación. Si lo dejas vacío, usamos 30 minutos."
        onChange={(e) => setObjetivo(e.target.value)}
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
      <Selector etiqueta="Cuidado prioritario" value={prioridad} onChange={(e) => setPrioridad(e.target.value as Prioridad)}>
        {PRIORIDADES.map((p) => (
          <option key={p} value={p}>
            {ETIQUETA_PRIORIDAD[p]}
          </option>
        ))}
      </Selector>
      <Boton type="submit">Guardar cambios</Boton>
      </fieldset>
    </form>
  );
}
