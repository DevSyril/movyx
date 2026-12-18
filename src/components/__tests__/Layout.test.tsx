import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Layout } from "../Layout";

function renderLayout(route = "/") {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Layout>Test Content</Layout>
    </MemoryRouter>,
  );
}

describe("Layout", () => {
  it("renders children in the main region", () => {
    renderLayout();
    expect(screen.getByRole("main")).toHaveTextContent("Test Content");
  });

  it("renders desktop and mobile navigation", () => {
    renderLayout();
    expect(screen.getByRole("navigation", { name: /navigation principale/i })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: /navigation mobile/i })).toBeInTheDocument();
  });

  it("renders the brand linking home", () => {
    renderLayout("/watchlist");
    expect(screen.getByRole("link", { name: /movyx, accueil/i })).toHaveAttribute("href", "/");
  });

  it("offers search from the top bar", () => {
    renderLayout();
    expect(screen.getByRole("button", { name: /rechercher/i })).toBeInTheDocument();
  });
});
