import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../test/render";

const listNights = vi.fn(async () => [] as unknown[]);
const createNight = vi.fn(async () => 5);
vi.mock("../nights/repo", () => ({ listNights: () => listNights(), createNight: () => createNight() }));

import { NightsPage } from "./NightsPage";

describe("NightsPage", () => {
  it("refreshes the nights list after creating a night", async () => {
    renderAt(<NightsPage />);
    await screen.findByText("Aucune soirée prévue.");
    const callsBefore = listNights.mock.calls.length;
    await userEvent.type(screen.getByLabelText("Nom de la soirée"), "Nuit SF");
    const when = screen.getByLabelText("Date et heure");
    await userEvent.type(when, "2099-01-01T20:00");
    await userEvent.click(screen.getByRole("button", { name: "Créer" }));
    await screen.findByText("autre page");
    expect(createNight).toHaveBeenCalled();
    expect(listNights.mock.calls.length).toBeGreaterThan(callsBefore);
  });
});
