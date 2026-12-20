import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TitleStage, type StageStream } from "../TitleStage";

const embed = (label: string | undefined, sourceName: string, noReferrer?: boolean): StageStream => ({
  sourceId: sourceName,
  sourceName,
  stream: { url: `https://${label ?? "x"}.example/${sourceName}`, quality: "Auto", type: "iframe", label, noReferrer },
});
const vidzy = embed("vidzy", "french-stream.net");
const uqload = embed("uqload", "french-stream.net", true);

const renderStage = (streams: StageStream[], current = streams[0]) =>
  render(<TitleStage title="Dune" info={null} playing onClose={vi.fn()} streams={streams} current={current} onSelect={vi.fn()} />);

describe("TitleStage source select", () => {
  it("names each hoster instead of repeating the quality", async () => {
    renderStage([vidzy, uqload]);
    expect(screen.getByText("vidzy")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("combobox", { name: /lecteur/i }));
    expect(await screen.findByTitle(/^uqload/)).toBeInTheDocument();
  });

  it("does not show the site, except for a stream without a name", () => {
    const { unmount } = renderStage([vidzy]);
    expect(screen.queryByText(/french-stream/)).not.toBeInTheDocument();
    unmount();
    renderStage([embed(undefined, "Hors ligne")]);
    expect(screen.getByText("Hors ligne · Auto")).toBeInTheDocument();
  });

  it("shows the language of each stream as a flag, and a globe when unknown", async () => {
    const vff = { ...vidzy, stream: { ...vidzy.stream, language: "fr" as const } };
    const vost = { ...uqload, stream: { ...uqload.stream, language: "vostfr" as const } };
    renderStage([vff, vost, embed("dood", "french-stream.net")]);
    expect(screen.getByRole("img", { name: "Français" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("combobox", { name: /lecteur/i }));
    expect(await screen.findByTitle("uqload – Version originale sous-titrée en français")).toBeInTheDocument();
    const flags = (title: string) => screen.getAllByTitle(title)[0].querySelectorAll(".language-flag svg");
    expect(flags("uqload – Version originale sous-titrée en français")).toHaveLength(2);
    expect(flags("vidzy – Français")).toHaveLength(1);
    expect(screen.getByTitle("dood – Langue non précisée").querySelector(".language-flag svg")).not.toBeNull();
  });

  it("hides the referrer only for the hosters that need it", () => {
    const { unmount } = renderStage([vidzy, uqload]);
    expect(screen.getByTitle(/dune —/i)).toHaveAttribute("referrerpolicy", "origin");
    unmount();
    renderStage([vidzy, uqload], uqload);
    expect(screen.getByTitle(/dune —/i)).toHaveAttribute("referrerpolicy", "no-referrer");
  });
});
