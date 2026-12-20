import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Nav } from "../Nav";

describe("Nav", () => {
  it("renders the top-bar sections as links with their routes", () => {
    render(<MemoryRouter><Nav /></MemoryRouter>);
    const expected: [RegExp, string][] = [
      [/accueil/i, "/"],
      [/explorer/i, "/browse"],
      [/watchlist/i, "/watchlist"],
      [/historique/i, "/history"],
      [/soirées/i, "/nights"],
      [/foot/i, "/football"],
      [/téléchargements/i, "/downloads"],
    ];
    for (const [name, href] of expected) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    }
  });

  it("marks the current page", () => {
    render(<MemoryRouter initialEntries={["/watchlist"]}><Nav /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /watchlist/i })).toHaveAttribute("aria-current", "page");
  });
});
