import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Nav } from "../Nav";

function renderWithRouter(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe("Nav", () => {
  it("renders all 6 menu items with correct routes", () => {
    renderWithRouter(<Nav />);
    expect(screen.getByRole("menuitem", { name: /accueil/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /recherche/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /watchlist/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /soirées/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /foot/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /réglages/i })).toBeInTheDocument();
  });
});
