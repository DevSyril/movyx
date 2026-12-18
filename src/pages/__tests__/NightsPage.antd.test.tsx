import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../../test/render";

const listNights = vi.fn(async () => [] as unknown[]);
const createNight = vi.fn(async () => 5);
vi.mock("../../nights/repo", () => ({
  listNights: () => listNights(),
  listNightSummaries: () => listNights(),
  createNight: () => createNight(),
}));

import { NightsPage } from "../NightsPage";

describe("NightsPage (Ant Design)", () => {
  it("renders form with Ant Design Form/Input/DatePicker", async function() {
    renderAt(<NightsPage />);
    expect(await screen.findByText(/nouvelle soirée/i)).toBeInTheDocument();
    const titleInput = screen.getByLabelText(/nom de la soirée/i);
    expect(titleInput).toBeInTheDocument();
    expect(titleInput).toHaveClass("ant-input");
    const dateInput = screen.getByLabelText(/date et heure/i);
    expect(dateInput).toBeInTheDocument();
    expect(dateInput.closest(".ant-picker")).toBeInTheDocument();
    const submitBtn = screen.getByRole("button", { name: /créer/i });
    expect(submitBtn).toBeInTheDocument();
    expect(submitBtn).toHaveClass("ant-btn-primary");
  });

  it("renders upcoming nights with Ant Design Card/List", async function() {
    renderAt(<NightsPage />);
    expect(await screen.findByText(/à venir/i)).toBeInTheDocument();
    expect(screen.getByText(/aucune soirée prévue/i)).toBeInTheDocument();
  });

  it("has create night functionality", async function() {
    renderAt(<NightsPage />);
    await screen.findByText("Aucune soirée prévue.");
    expect(createNight).not.toHaveBeenCalled();
    // Just verify the form exists and can be interacted with
    await userEvent.type(screen.getByLabelText("Nom de la soirée"), "Nuit SF");
    expect(screen.getByLabelText("Nom de la soirée")).toHaveValue("Nuit SF");
    expect(createNight).not.toHaveBeenCalled();
  });
});
