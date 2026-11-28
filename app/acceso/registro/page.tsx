"use client";

import Link from "next/link";
import { useState } from "react";
import { Marco } from "@/components/marco";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Logotipo } from "@/components/ui/mascota-avatar";
import { NavLegal } from "@/components/nav-legal";
import { registrarse } from "@/lib/servicios";

export default function Registro() {
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState("");
  const [enCurso, setEnCurso] = useState(false);
  const [creada, setCreada] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setEnCurso(true);
    const r = await registrarse(correo, contrasena);
    setEnCurso(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setCreada(true);
  }

  return (
    <Marco>
      <header>
        <Logotipo />
      </header>
      <h1 className="mt-6 text-display font-black tracking-tight">Crear mi cuenta</h1>
      {creada ? (
        <>
          <Aviso className="mt-6">
            Te enviamos un correo a <strong>{correo}</strong>. Abre el enlace para confirmar tu cuenta. Si no llega en unos minutos, revisa la carpeta de spam.
          </Aviso>
          <p className="mt-6 text-cuerpo text-suave-texto">Cuando confirmes tu correo, vuelve a entrar con tu correo y tu contraseña.</p>
          <Link href="/acceso" className="mt-6 block text-center text-cuerpo font-black underline">
            Ir a entrar
          </Link>
        </>
      ) : (
        <>
          <p className="mt-2 text-cuerpo text-suave-texto">Escribe un correo y una contraseña. Te enviaremos un correo para confirmarlo.</p>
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
            <Campo
              etiqueta="Crea una contraseña (mínimo 8 caracteres)"
              type="password"
              autoComplete="new-password"
              placeholder="Tu contraseña"
              value={contrasena}
              error={error}
              onChange={(e) => {
                setContrasena(e.target.value);
                setError("");
              }}
            />
            <Boton type="submit" disabled={enCurso}>
              {enCurso ? "Creando cuenta…" : "Crear cuenta"}
            </Boton>
          </form>
          <Link href="/acceso" className="mt-6 block text-center text-cuerpo font-black underline">
            Ya tengo cuenta
          </Link>
        </>
      )}
      <NavLegal prefijo="Al continuar aceptas" className="mt-10" />
    </Marco>
  );
}
