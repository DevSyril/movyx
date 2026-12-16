import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "../../test/render";

vi.mock("../../lib/settings", () => ({
  DEFAULT_SETTINGS: { tmdbKey: "", rawgKey: "", footballKey: "", region: "FR" },
  useSettings: () => ({
    settings: { tmdbKey: "test", rawgKey: "", footballKey: "", region: "FR" },
    save: vi.fn(async () => {}),
  }),
}));

import { SettingsPage } from "../SettingsPage";

describe("SettingsPage (Ant Design)", () => {
  it("renders API key inputs with Ant Design Input.Password", async function() {
    renderAt(<SettingsPage />);
    expect(await screen.findByRole("heading", { name: /réglages/i })).toBeInTheDocument();
    const tmdbInput = document.querySelector('input[type="password"]');
    expect(tmdbInput).toBeInTheDocument();
    expect(tmdbInput).toHaveClass("ant-input");
    // Input.Password has built-in visibility toggle (eye icon)
    const eyeIcon = document.querySelector('[aria-label="eye-invisible"]');
    expect(eyeIcon).toBeInTheDocument();
  });

  it("renders region select with Ant Design Select", async function() {
    renderAt(<SettingsPage />);
    const regionSelect = screen.getByRole("combobox", { name: /pays pour/i });
    expect(regionSelect).toBeInTheDocument();
    expect(regionSelect.closest(".ant-select")).toBeInTheDocument();
  });

  it("renders save button with Ant Design Button primary", async function() {
    renderAt(<SettingsPage />);
    const saveBtn = screen.getByRole("button", { name: /enregistrer/i });
    expect(saveBtn).toBeInTheDocument();
    expect(saveBtn).toHaveClass("ant-btn-primary");
  });

  it("shows saved message after submit", async function() {
    renderAt(<SettingsPage />);
    await userEvent.click(screen.getByRole("button", { name: /enregistrer/i }));
    expect(await screen.findByText(/enregistré/i)).toBeInTheDocument();
  });

  it("renders attribution with Ant Design Typography", async function() {
    renderAt(<SettingsPage />);
    expect(screen.getByText(/données fournies par tmdb/i)).toBeInTheDocument();
  });
});
