"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Marco } from "@/components/marco";
import { Aviso } from "@/components/ui/aviso";
import { Logotipo } from "@/components/ui/mascota-avatar";
import { NavLegal } from "@/components/nav-legal";

/**
 * Supabase vuelve aquí tras el enlace del correo. El resultado viene en el #fragmento de la dirección.
 * No se usa ni se guarda ningún token: solo se lee si el enlace funcionó.
 */
export default function Confirmado() {
  const [estado, setEstado] = useState<"leyendo" | "ok" | "error">("leyendo");

  useEffect(() => {
    const parametros = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const fallo = parametros.has("error") || parametros.has("error_code");
    // Se borra el fragmento para que el enlace no quede visible en la barra de direcciones.
    window.history.replaceState(null, "", window.location.pathname);
    // El resultado depende de la dirección que abrió la página, que solo existe en el navegador.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEstado(fallo ? "error" : "ok");
  }, []);

  return (
    <Marco>
      <header>
        <Logotipo />
      </header>
      {estado === "leyendo" ? null : estado === "ok" ? (
        <>
          <h1 className="mt-6 text-display font-black tracking-tight">Correo confirmado</h1>
          <Aviso className="mt-6">Tu cuenta ya está lista. Entra con tu correo y tu contraseña.</Aviso>
          <Link href="/acceso" className="mt-6 block text-center text-cuerpo font-black underline">
            Ir a entrar
          </Link>
        </>
      ) : (
        <>
          <h1 className="mt-6 text-display font-black tracking-tight">Este enlace ya no sirve</h1>
          <Aviso className="mt-6">El enlace no es válido o caducó. Pide un correo de confirmación nuevo desde la pantalla de entrar.</Aviso>
          <Link href="/acceso" className="mt-6 block text-center text-cuerpo font-black underline">
            Ir a entrar
          </Link>
        </>
      )}
      <NavLegal prefijo="Al continuar aceptas" className="mt-10" />
    </Marco>
  );
}
