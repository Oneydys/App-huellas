"use client";

import Link from "next/link";
import { useState } from "react";
import { Marco } from "@/components/marco";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Logotipo } from "@/components/ui/mascota-avatar";
import { NavLegal } from "@/components/nav-legal";
import { pedirRecuperacion } from "@/lib/servicios";

export default function Recuperar() {
  const [correo, setCorreo] = useState("");
  const [error, setError] = useState("");
  const [enCurso, setEnCurso] = useState(false);
  const [enviado, setEnviado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setEnCurso(true);
    const r = await pedirRecuperacion(correo);
    setEnCurso(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setEnviado(true);
  }

  return (
    <Marco>
      <header>
        <Logotipo />
      </header>
      <h1 className="mt-6 text-display font-black tracking-tight">Recuperar contraseña</h1>
      {enviado ? (
        <>
          {/* Mismo mensaje exista o no el correo, para que nadie pueda saber qué correos tienen cuenta. */}
          <Aviso className="mt-6">
            Si ese correo tiene una cuenta, te enviamos un enlace para cambiar la contraseña. Revisa también la carpeta de spam.
          </Aviso>
          <Link href="/acceso" className="mt-6 block text-center text-cuerpo font-black underline">
            Volver a entrar
          </Link>
        </>
      ) : (
        <>
          <p className="mt-2 text-cuerpo text-suave-texto">Escribe tu correo y te enviaremos un enlace para crear una contraseña nueva.</p>
          <form onSubmit={enviar} noValidate className="mt-6 flex flex-col gap-4">
            <Campo
              etiqueta="Tu correo"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="nombre@correo.com"
              value={correo}
              error={error}
              onChange={(e) => {
                setCorreo(e.target.value);
                setError("");
              }}
            />
            <Boton type="submit" disabled={enCurso}>
              {enCurso ? "Enviando…" : "Enviar enlace"}
            </Boton>
          </form>
        </>
      )}
      <NavLegal prefijo="Al continuar aceptas" className="mt-10" />
    </Marco>
  );
}
