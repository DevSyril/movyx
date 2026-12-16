import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../../test/render";

vi.mock("../../nights/repo", () => ({
  getNight: async () => ({ id: 1, title: "Nuit SF", startsAt: "2099-01-01T20:00:00Z", notes: "", chosenItem: null }),
  listGuests: async () => [],
  listCandidates: async () => [],
  listVotes: async () => [],
  refOf: (i: { source: string; kind: string; id: string }) => `${i.source}:${i.kind}:${i.id}`,
}));
vi.mock("../../watchlist/repo", () => ({ listWatchlist: async () => [] }));
vi.mock("../../lib/settings", () => ({ useSettings: () => ({ settings: undefined, save: vi.fn() }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => "/denied/soiree.ics", confirm: async () => false }));
vi.mock("@tauri-apps/plugin-fs", () => ({ writeTextFile: async () => { throw new Error("forbidden path"); } }));
vi.mock("antd", async () => {
  const antd = await vi.importActual("antd");
  return { ...antd, message: { error: vi.fn(), success: vi.fn(), info: vi.fn() } };
});
vi.mock("../../components/Icon", () => ({ Icon: () => <span data-testid="icon" /> }));

import { NightDetailPage } from "../NightDetailPage";

describe("NightDetailPage (Ant Design)", () => {
  it("shows an error message when the agenda export cannot be written", async function() {
    const { message } = await import("antd");
    renderAt(<NightDetailPage />, { path: "/nights/:id", route: "/nights/1" });
    await userEvent.click(await screen.findByRole("button", { name: /exporter vers l'agenda/i }));
    expect(message.error).toHaveBeenCalledWith(expect.stringMatching(/impossible d'enregistrer le fichier/i));
  });

  it("renders night title with Ant Design Typography", async function() {
    renderAt(<NightDetailPage />, { path: "/nights/:id", route: "/nights/1" });
    expect(await screen.findByText(/nuit sf/i)).toBeInTheDocument();
  });

  it("renders edit form with Ant Design Form/Input/Textarea", async function() {
    renderAt(<NightDetailPage />, { path: "/nights/:id", route: "/nights/1" });
    await userEvent.click(await screen.findByRole("button", { name: /modifier/i }));
    expect(await screen.findByLabelText(/nom/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/date et heure/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/notes/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /enregistrer/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /annuler/i })).toBeInTheDocument();
  });

  it("renders guests section with Ant Design Tag/Chip", async function() {
    renderAt(<NightDetailPage />, { path: "/nights/:id", route: "/nights/1" });
    expect(await screen.findByText(/invités/i)).toBeInTheDocument();
  });

  it("renders candidates with Ant Design Card and vote buttons", async function() {
    renderAt(<NightDetailPage />, { path: "/nights/:id", route: "/nights/1" });
    expect(await screen.findByText(/films proposés/i)).toBeInTheDocument();
  });

  it("renders propose movie section with Ant Design Input.Search", async function() {
    renderAt(<NightDetailPage />, { path: "/nights/:id", route: "/nights/1" });
    expect(await screen.findByText(/proposer un film/i)).toBeInTheDocument();
    const searchInput = screen.getByPlaceholderText(/chercher un film/i);
    expect(searchInput).toBeInTheDocument();
    expect(searchInput).toHaveClass("ant-input");
  });
});
