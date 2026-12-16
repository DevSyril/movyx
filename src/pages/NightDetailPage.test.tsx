import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../test/render";

vi.mock("../nights/repo", () => ({
  getNight: async () => ({ id: 1, title: "Nuit SF", startsAt: "2099-01-01T20:00:00Z", notes: "", chosenItem: null }),
  listGuests: async () => [],
  listCandidates: async () => [],
  listVotes: async () => [],
  refOf: (i: { source: string; kind: string; id: string }) => `${i.source}:${i.kind}:${i.id}`,
}));
vi.mock("../watchlist/repo", () => ({ listWatchlist: async () => [] }));
vi.mock("../lib/settings", () => ({ useSettings: () => ({ settings: undefined, save: vi.fn() }) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => "/denied/soiree.ics", confirm: async () => false }));
vi.mock("@tauri-apps/plugin-fs", () => ({ writeTextFile: async () => { throw new Error("forbidden path"); } }));
vi.mock("antd", async () => {
  const antd = await vi.importActual("antd");
  return { ...antd, message: { error: vi.fn(), success: vi.fn(), info: vi.fn() } };
});

import { NightDetailPage } from "./NightDetailPage";

describe("NightDetailPage", () => {
  it("shows an error message when the agenda export cannot be written", async () => {
    const { message } = await import("antd");
    renderAt(<NightDetailPage />, { path: "/nights/:id", route: "/nights/1" });
    await userEvent.click(await screen.findByRole("button", { name: /Exporter vers l'agenda/ }));
    expect(message.error).toHaveBeenCalledWith(expect.stringMatching(/Impossible d'enregistrer le fichier/));
  });
});
