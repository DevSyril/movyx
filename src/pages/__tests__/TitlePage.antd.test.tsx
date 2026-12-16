import { beforeAll, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderAt } from "../../test/render";

vi.mock("../../media/tmdb", () => ({
  detailsTmdb: async () => ({
    source: "tmdb",
    kind: "movie",
    id: "1",
    title: "Dune",
    year: 2021,
    poster: "https://example.com/poster.jpg",
    genres: ["Science-Fiction", "Adventure"],
    overview: "A mythic journey.",
    providers: [{ name: "Netflix", logo: "https://example.com/nf.png", type: "flatrate", url: "https://netflix.com" }],
    providersLink: "https://justwatch.com",
    externalLinks: [{ label: "IMDb", url: "https://imdb.com" }],
    trailerUrl: "https://youtube.com/trailer",
    totalUnits: null,
    ongoing: false,
  }),
}));
vi.mock("../../media/anilist", () => ({ detailsAnilist: vi.fn() }));
vi.mock("../../media/rawg", () => ({ detailsRawg: vi.fn() }));
vi.mock("../../components/WatchlistButton", () => ({ WatchlistButton: () => <button data-testid="watchlist-btn">Ajouter</button> }));
vi.mock("../../components/Icon", () => ({ Icon: () => <span data-testid="icon" /> }));
vi.mock("../../components/ExternalLink", () => ({ ExternalLink: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>, openExternal: vi.fn() }));

// Mock settings with keys by default
vi.mock("../../lib/settings", () => ({
  useSettings: () => ({ settings: { tmdbKey: "t", rawgKey: "r", footballKey: "", region: "FR" }, save: vi.fn() }),
}));

describe("TitlePage (Ant Design) - with keys", () => {
  it("renders title hero with Ant Design Card/Typography", async function() {
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    expect(await screen.findByRole("heading", { name: /dune/i })).toBeInTheDocument();
    expect(screen.getByText(/science-fiction · adventure/i)).toBeInTheDocument();
    expect(screen.getByText(/a mythic journey/i)).toBeInTheDocument();
  });

  it("renders badge with Ant Design Tag", async function() {
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    expect(await screen.findByText(/film/i)).toBeInTheDocument();
  });

  it("renders watchlist button with Ant Design Button", async function() {
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    expect(await screen.findByRole("button", { name: /ajouter/i })).toBeInTheDocument();
  });

  it("renders trailer button with Ant Design Button", async function() {
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    expect(await screen.findByRole("button", { name: /bande-annonce/i })).toBeInTheDocument();
  });

  it("renders providers with Ant Design Button/List", async function() {
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    expect(await screen.findByRole("heading", { name: /où regarder/i })).toBeInTheDocument();
    expect(await screen.findByText(/abonnement/i)).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /netflix/i })).toBeInTheDocument();
  });

  it("renders external links with Ant Design Button ghost", async function() {
    const { TitlePage } = await import("../TitlePage");
    renderAt(<TitlePage />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    expect(await screen.findByRole("link", { name: /imdb/i })).toBeInTheDocument();
  });
});

describe("TitlePage (Ant Design) - without key", () => {
  beforeAll(() => {
    vi.resetModules();
    vi.doMock("../../lib/settings", () => ({
      useSettings: () => ({ settings: { tmdbKey: "", rawgKey: "", footballKey: "", region: "FR" }, save: vi.fn() }),
    }));
  });

  it("shows key missing with Ant Design Alert/Result", async function() {
    const { TitlePage: TitlePageNoKey } = await import("../TitlePage");
    renderAt(<TitlePageNoKey />, { path: "/title/:source/:kind/:id", route: "/title/tmdb/movie/1" });
    expect(await screen.findByText(/ajoute ta clé tmdb/i)).toBeInTheDocument();
  });
});
