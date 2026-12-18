import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import dayjs from "dayjs";
import "dayjs/locale/fr";
import { renderAt } from "../../test/render";
import type { NightSummary } from "../../nights/repo";

dayjs.locale("fr");
let nights: NightSummary[] = [];
vi.mock("../../nights/repo", () => ({
  listNightSummaries: async () => nights,
  createNight: vi.fn(async () => 1),
}));

import { NightsPage } from "../NightsPage";

const at = (days: number, h = 20, m = 30) => dayjs().add(days, "day").hour(h).minute(m).second(0).toISOString();
const night = (p: Partial<NightSummary> & Pick<NightSummary, "id" | "title" | "startsAt">): NightSummary => ({
  notes: "", chosenItem: null, guests: 0, candidates: 0, chosenTitle: null, chosenPoster: null, ...p,
});

describe("NightsPage overview", () => {
  beforeEach(() => {
    nights = [
      night({ id: 1, title: "Marathon Ghibli", startsAt: at(-40), guests: 5, chosenItem: "x", chosenTitle: "Le Voyage de Chihiro", chosenPoster: "p.jpg" }),
      night({ id: 2, title: "Soirée horreur", startsAt: at(-10), guests: 3 }),
      night({ id: 3, title: "Nuit SF chez Léa", startsAt: at(2), guests: 6, candidates: 5, chosenItem: "z", chosenTitle: "Dune" }),
      night({ id: 4, title: "Comédies", startsAt: at(9, 21, 0) }),
    ];
  });

  it("shows the next night as a ticket with its counts and film", async () => {
    renderAt(<NightsPage />);
    const ticket = await screen.findByRole("link", { name: /prochaine soirée : nuit sf chez léa/i });
    expect(ticket).toHaveAttribute("href", "/nights/3");
    expect(within(ticket).getByText(/dans 2 jours, à 20:30/i)).toBeInTheDocument();
    expect(within(ticket).getByText("6 invités")).toBeInTheDocument();
    expect(within(ticket).getByText(/on regarde dune/i)).toBeInTheDocument();
    // the others still to come are listed apart
    expect(within(screen.getByRole("region", { name: /à venir/i })).getByText("Comédies")).toBeInTheDocument();
  });

  it("lists past nights in the history, most recent first, with the film watched", async () => {
    renderAt(<NightsPage />);
    const history = await screen.findByRole("region", { name: /historique/i });
    const items = within(history).getAllByRole("listitem");
    expect(items.map((li) => within(li).getByRole("link").querySelector("strong")?.textContent)).toEqual(["Soirée horreur", "Marathon Ghibli"]);
    expect(within(history).getByText("On a regardé Le Voyage de Chihiro")).toBeInTheDocument();
    expect(within(history).getByText("Aucun film choisi")).toBeInTheDocument();
  });

  it("places nights on the month calendar and lets a free day start a new one", async () => {
    renderAt(<NightsPage />);
    const cal = await screen.findByRole("region", { name: /calendrier des soirées/i });
    expect(within(cal).getByRole("heading", { name: dayjs().format("MMMM YYYY") })).toBeInTheDocument();

    const target = dayjs().add(1, "day");
    if (!target.isSame(dayjs(), "month")) await userEvent.click(within(cal).getByRole("button", { name: /mois suivant/i }));
    await userEvent.click(within(cal).getByRole("button", { name: `Prévoir une soirée le ${target.format("dddd D MMMM")}` }));
    // the evening of that day (antd names the weekday in its own locale outside the app's ConfigProvider)
    const value = (screen.getByLabelText("Date et heure") as HTMLInputElement).value;
    expect(value).toMatch(new RegExp(`\\b${target.date()}\\b.*${target.year()}, 20:30$`));
    expect(screen.getByLabelText("Nom de la soirée")).toHaveFocus();
  });

  it("moves between months", async () => {
    renderAt(<NightsPage />);
    const cal = await screen.findByRole("region", { name: /calendrier des soirées/i });
    await userEvent.click(within(cal).getByRole("button", { name: /mois précédent/i }));
    expect(within(cal).getByRole("heading", { name: dayjs().subtract(1, "month").format("MMMM YYYY") })).toBeInTheDocument();
    await userEvent.click(within(cal).getByRole("button", { name: /aujourd'hui/i }));
    expect(within(cal).getByRole("heading", { name: dayjs().format("MMMM YYYY") })).toBeInTheDocument();
  });
});
