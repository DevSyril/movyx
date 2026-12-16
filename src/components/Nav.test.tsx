import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Nav } from "./Nav";

describe("Nav", () => {
  it("renders the six sections as menu items", () => {
    render(
      <MemoryRouter>
        <Nav />
      </MemoryRouter>,
    );
    for (const name of ["Accueil", "Recherche", "Watchlist", "Soirées", "Foot", "Réglages"]) {
      expect(screen.getByRole("menuitem", { name: new RegExp(name) })).toBeInTheDocument();
    }
  });
});