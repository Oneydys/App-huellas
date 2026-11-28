"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Marco } from "@/components/marco";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Logotipo } from "@/components/ui/mascota-avatar";
import { NavLegal } from "@/components/nav-legal";
import { nuevaContrasena } from "@/lib/servicios";

/**
 * Pantalla del enlace de recuperación. El token llega en el #fragmento; se lee una vez,
 * se borra de la barra de direcciones y solo se envía al servidor. No se guarda en el navegador.
 */
export default function NuevaContrasena() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState("");
  const [enCurso, setEnCurso] = useState(false);
  const [lista, setLista] = useState(false);

  useEffect(() => {
    const parametros = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const valido = parametros.get("type") === "recovery" ? parametros.get("access_token") : null;
    window.history.replaceState(null, "", window.location.pathname);
    // El token solo existe en el navegador, en la dirección del enlace recibido.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(valido);
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError("");
    setEnCurso(true);
    const r = await nuevaContrasena(token, contrasena);
    setEnCurso(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setToken(null);
    setLista(true);
  }

  return (
    <Marco>
      <header>
        <Logotipo />
      </header>
      <h1 className="mt-6 text-display font-black tracking-tight">Nueva contraseña</h1>
      {token === undefined ? null : lista ? (
        <>
          <Aviso className="mt-6">Tu contraseña se cambió. Ya puedes entrar con la nueva.</Aviso>
          <Link href="/acceso" className="mt-6 block text-center text-cuerpo font-black underline">
            Ir a entrar
          </Link>
        </>
      ) : token === null ? (
        <>
          <Aviso className="mt-6">Este enlace no es válido o ya caducó. Pide uno nuevo desde «Olvidé mi contraseña».</Aviso>
          <Link href="/acceso/recuperar" className="mt-6 block text-center text-cuerpo font-black underline">
            Pedir un enlace nuevo
          </Link>
        </>
      ) : (
        <form onSubmit={guardar} noValidate className="mt-6 flex flex-col gap-4">
          <Campo
            etiqueta="Nueva contraseña (mínimo 8 caracteres)"
            type="password"
            autoComplete="new-password"
            placeholder="Tu nueva contraseña"
            value={contrasena}
            error={error}
            onChange={(e) => {
              setContrasena(e.target.value);
              setError("");
            }}
          />
          <Boton type="submit" disabled={enCurso}>
            {enCurso ? "Guardando…" : "Guardar contraseña"}
          </Boton>
        </form>
      )}
      <NavLegal prefijo="Al continuar aceptas" className="mt-10" />
    </Marco>
  );
}
