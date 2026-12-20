import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { getDownloadFolder } from "../lib/downloadFolder";
import { DownloadFolder } from "./DownloadFolder";

const open = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/plugin-dialog", () => ({ open }));
beforeEach(() => localStorage.clear());

it("sets the folder once for all, and can go back to asking", async () => {
  render(<DownloadFolder />);
  expect(screen.getByText("Demandé à chaque téléchargement")).toBeInTheDocument();

  open.mockResolvedValue(null); // cancelled
  await userEvent.click(screen.getByRole("button", { name: /choisir un dossier/i }));
  expect(getDownloadFolder()).toBeNull();

  open.mockResolvedValue("/media/films");
  await userEvent.click(screen.getByRole("button", { name: /choisir un dossier/i }));
  expect(await screen.findByText("/media/films")).toBeInTheDocument();
  expect(getDownloadFolder()).toBe("/media/films");

  await userEvent.click(screen.getByRole("button", { name: /toujours demander/i }));
  expect(getDownloadFolder()).toBeNull();
});
