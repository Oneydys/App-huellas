import { describe, expect, it } from "vitest";
import { IDS_PERSONAJE, PERSONAJES, personajesPermitidos } from "./personajes";

describe("personajesPermitidos", () => {
  it("gratis ofrece solo Milo y Toby", () => {
    expect(personajesPermitidos("gratis").map((p) => p.nombreSugerido)).toEqual(["Milo", "Toby"]);
  });

  it("Pro ofrece los cuatro personajes originales con sus nombres, sin Toby", () => {
    expect(personajesPermitidos("prueba-simulada").map((p) => p.nombreSugerido)).toEqual(["Milo", "Nala", "Max", "Mía"]);
  });

  it("Toby es independiente de Max: distinto id y distinta imagen", () => {
    const toby = PERSONAJES.find((p) => p.id === "toby");
    const max = PERSONAJES.find((p) => p.id === "beagle");
    expect(toby).toBeDefined();
    expect(max?.nombreSugerido).toBe("Max");
    expect(toby?.imagen).not.toBe(max?.imagen);
  });

  it("los IDs de personaje existentes no cambian", () => {
    expect(IDS_PERSONAJE).toEqual(expect.arrayContaining(["europeo", "persa", "beagle", "husky"]));
  });
});
