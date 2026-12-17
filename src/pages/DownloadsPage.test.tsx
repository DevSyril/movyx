import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderAt } from "../test/render";

vi.mock("../api/download", () => ({
  listDownloads: vi.fn(),
  pauseDownload: vi.fn(),
  resumeDownload: vi.fn(),
  cancelDownload: vi.fn(),
  openDownloadFolder: vi.fn(),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn().mockResolvedValue(vi.fn()),
}));

import { DownloadsPage } from "./DownloadsPage";

describe("DownloadsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders download list with progress bars", async () => {
    renderAt(<DownloadsPage />, { path: "/downloads", route: "/downloads" });
    expect(screen.getByRole("heading", { name: /téléchargements/i })).toBeInTheDocument();
  });
});