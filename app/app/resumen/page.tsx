"use client";

import { Copy, Download, Printer, Share2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { GraficoPeso } from "@/components/grafico-peso";
import { SinMascota } from "@/components/sin-mascota";
import { Aviso } from "@/components/ui/aviso";
import { Aparece, Escalonado } from "@/components/ui/aparece";
import { Boton } from "@/components/ui/boton";
import { MascotaAvatar } from "@/components/ui/mascota-avatar";
import { Chip } from "@/components/ui/chip";
import { descargarArchivo } from "@/lib/descargar";
import { formatearFecha } from "@/lib/fechas";
import { PLANTILLA } from "@/lib/plantilla";
import { historialDePeso } from "@/lib/registros";
import { construirResumen, resumenATexto } from "@/lib/resumen";
import { useVistaMascota } from "@/lib/store/vistas";

export default function Resumen() {
  const { mascota, hoy, registros } = useVistaMascota();
  const [mensaje, setMensaje] = useState("");

  if (!mascota) return <SinMascota />;
  const resumen = construirResumen(mascota, registros, hoy);
  const texto = resumenATexto(resumen);
  const [datos, ...secciones] = resumen.secciones;
  const pesos = historialDePeso(registros, mascota.id).slice(-6);

  /** Menú nativo del teléfono (WhatsApp, correo, etc.); si no existe, se copia el texto como alternativa. */
  async function compartir() {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title: resumen.titulo, text: texto });
        setMensaje("Compartido.");
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setMensaje("No pudimos abrir el menú de compartir. Copia el texto o descárgalo.");
      }
      return;
    }
    await copiar();
    setMensaje("Tu navegador no permite compartir directamente: copiamos el texto para que lo pegues donde quieras.");
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setMensaje("Copiado. Ya puedes pegarlo en un mensaje o en un correo.");
    } catch {
      setMensaje("No pudimos copiarlo automáticamente. Usa «Descargar» o selecciona el texto.");
    }
  }

  return (
    <Escalonado className="documento-hoja flex flex-col gap-6 pb-32">
      <Aparece className="no-imprimir flex flex-col gap-4">
        <div>
          <p className="text-etiqueta font-black tracking-wider text-suave-texto">RESUMEN PARA EL VETERINARIO</p>
          <h1 className="text-display font-black tracking-tight">Listo para la consulta</h1>
        </div>
        <Aviso>
          Reúne lo que registraste y cabe en una hoja al imprimirlo. {PLANTILLA.textos.avisoNoVeterinario}
        </Aviso>
      </Aparece>

      <Aparece>
        <article aria-label={resumen.titulo} className="documento rounded-tarjeta border border-linea bg-papel p-4">
          {/* Cabecera con el logotipo oficial del proyecto (sin cambios de forma ni color). */}
          <div className="flex items-center justify-between gap-3 pb-3">
            <Image src="/images/peluvet-logo.png" alt={PLANTILLA.nombreApp} width={51} height={56} className="documento-logo h-14 w-auto" />
            <p className="shrink-0 text-right text-cuerpo text-suave-texto">{formatearFecha(hoy)}</p>
          </div>
          {/* Portada: la mascota activa con su foto o personaje, igual que en el carnet. */}
          <div className="portada-resumen flex items-center gap-4 rounded-tarjeta bg-gradient-to-br from-naranja-claro to-naranja-hondo p-4">
            <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border-4 border-naranja bg-turquesa/20">
              <MascotaAvatar personaje={mascota.personaje} foto={mascota.foto} tamano={mascota.foto ? 72 : 64} />
            </span>
            <div className="min-w-0">
              <p className="text-etiqueta font-black tracking-wider text-tinta">{PLANTILLA.nombreApp.toUpperCase()} · RESUMEN PARA EL VETERINARIO</p>
              <h2 className="break-words text-display font-black tracking-tight text-tinta">{mascota.nombre}</h2>
            </div>
          </div>
          <header className="mt-3 border-b-2 border-tinta pb-1">
            <p className="text-etiqueta font-black tracking-wider text-suave-texto">Historial del carnet</p>
          </header>
          {resumen.esDemo && <Chip className="mt-2">DATOS DE DEMOSTRACIÓN</Chip>}

          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-cuerpo">
            {datos.lineas.map((l) => {
              const i = l.indexOf(": ");
              return (
                <div key={l}>
                  <dt className="text-etiqueta text-suave-texto">{l.slice(0, i)}</dt>
                  <dd className="break-words font-bold">{l.slice(i + 2)}</dd>
                </div>
              );
            })}
          </dl>

          {pesos.length >= 2 && (
            <div className="mt-3 max-w-xs">
              <GraficoPeso pesos={pesos} />
            </div>
          )}

          <div className="mt-4 flex flex-col gap-3">
            {secciones.map((s) => (
              <section key={s.titulo} className="break-inside-avoid">
                <h3 className="border-b border-linea pb-1 text-cuerpo font-black">{s.titulo}</h3>
                <ul className="mt-1 flex flex-col gap-1">
                  {s.lineas.map((l, i) => (
                    <li key={i} className="break-words text-cuerpo">
                      {l}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <footer className="pie-resumen mt-4 flex items-center justify-between gap-3 border-t border-linea pt-2 text-etiqueta text-suave-texto">
            <span className="font-black">{PLANTILLA.nombreApp} · Resumen para el veterinario</span>
          </footer>
          <p className="mt-2 text-etiqueta text-suave-texto">{resumen.aviso}</p>
        </article>
      </Aparece>

      <Aparece className="no-imprimir flex flex-col gap-3">
        <Boton onClick={() => window.print()}>
          <Printer aria-hidden className="size-5" />
          Imprimir o guardar como PDF
        </Boton>
        <Boton onClick={compartir}>
          <Share2 aria-hidden className="size-5" />
          Compartir resumen
        </Boton>
        <Boton variante="secundario" onClick={copiar}>
          <Copy aria-hidden className="size-5" />
          Copiar texto
        </Boton>
        <Boton
          variante="secundario"
          onClick={() => descargarArchivo(`resumen-${mascota.nombre.toLowerCase().replace(/[^a-z0-9]+/gi, "-")}.txt`, texto)}
        >
          <Download aria-hidden className="size-5" />
          Descargar como texto
        </Boton>
        <p role="status" aria-live="polite" className="min-h-5 text-center text-cuerpo text-suave-texto">
          {mensaje}
        </p>
      </Aparece>
    </Escalonado>
  );
}
