import { describe, expect, it } from "vitest";
import { leerUrlPublica } from "./config";

describe("leerUrlPublica", () => {
  it("devuelve la dirección de la variable PUBLIC_SITE_URL sin barra final", () => {
    expect(leerUrlPublica({ PUBLIC_SITE_URL: "https://huellas-git-ejemplo.vercel.app/" })).toBe("https://huellas-git-ejemplo.vercel.app");
  });

  it("acepta localhost para pruebas en la propia computadora", () => {
    expect(leerUrlPublica({ PUBLIC_SITE_URL: "http://localhost:3505" })).toBe("http://localhost:3505");
  });

  it("sin la variable devuelve null (las rutas de correo no envían nada)", () => {
    expect(leerUrlPublica({})).toBeNull();
    expect(leerUrlPublica({ PUBLIC_SITE_URL: "   " })).toBeNull();
  });

  it("rechaza http que no sea localhost", () => {
    expect(leerUrlPublica({ PUBLIC_SITE_URL: "http://ejemplo.com" })).toBeNull();
  });

  it("no depende de la cabecera Host: solo de la variable", () => {
    const entorno = { PUBLIC_SITE_URL: "https://peluvet-fija.ejemplo" };
    expect(leerUrlPublica(entorno)).toBe("https://peluvet-fija.ejemplo");
  });
});
