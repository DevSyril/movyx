import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EpisodePicker } from "./EpisodePicker";

const seasons = [
  { number: 1, name: "Saison 1", episodes: 2 },
  { number: 2, name: "Saison 2", episodes: 3 },
];

describe("EpisodePicker", () => {
  it("next on the last episode of a season goes to episode 1 of the next season", async () => {
    const onChange = vi.fn();
    render(<EpisodePicker seasons={seasons} value={{ season: 1, episode: 2 }} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /épisode suivant/i }));
    expect(onChange).toHaveBeenCalledWith({ season: 2, episode: 1 });
  });

  it("previous on episode 1 goes to the last episode of the previous season", async () => {
    const onChange = vi.fn();
    render(<EpisodePicker seasons={seasons} value={{ season: 2, episode: 1 }} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /épisode précédent/i }));
    expect(onChange).toHaveBeenCalledWith({ season: 1, episode: 2 });
  });

  it("disables previous on the first episode and next on the last one", () => {
    const { rerender } = render(<EpisodePicker seasons={seasons} value={{ season: 1, episode: 1 }} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: /épisode précédent/i })).toBeDisabled();
    rerender(<EpisodePicker seasons={seasons} value={{ season: 2, episode: 3 }} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: /épisode suivant/i })).toBeDisabled();
  });

  it("anime with an unknown count: next is never disabled", () => {
    render(<EpisodePicker totalEpisodes={null} value={{ season: 1, episode: 40 }} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: /épisode suivant/i })).toBeEnabled();
  });
});
