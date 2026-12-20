import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HashRouter, Link, MemoryRouter } from "react-router";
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

describe("Layout: back button", () => {
  const open = (route: string) => {
    window.history.replaceState(null, "", `/#${route}`);
    render(<HashRouter><Layout><Link to="/title/tmdb/movie/1">Dune</Link></Layout></HashRouter>);
  };
  const back = () => userEvent.click(screen.getByRole("button", { name: "Retour" }));

  beforeEach(() => window.history.replaceState(null, "", "/"));

  it("is absent from the home page", () => {
    open("/");
    expect(screen.queryByRole("button", { name: "Retour" })).not.toBeInTheDocument();
  });

  it("returns to the previous page, with its search", async () => {
    open("/search?q=dune");
    await userEvent.click(screen.getByRole("link", { name: "Dune" }));
    expect(window.location.hash).toBe("#/title/tmdb/movie/1");
    await back();
    await waitFor(() => expect(window.location.hash).toBe("#/search?q=dune"));
  });

  it("goes home when the app opened on this page", async () => {
    open("/watchlist");
    await back();
    await waitFor(() => expect(window.location.hash).toBe("#/"));
  });

  it("leaves the player for the title's sheet first", async () => {
    open("/title/tmdb/tv/9?s=1&e=2&play=1");
    await back();
    await waitFor(() => expect(window.location.hash).toBe("#/title/tmdb/tv/9?s=1&e=2"));
  });
});
