import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { TitleDetails } from "./TitleDetails";
import type { MediaDetails } from "../media/types";

const item = (more: Partial<MediaDetails>): MediaDetails => ({
  source: "tmdb", kind: "movie", id: "1", title: "Dune", genres: [], providers: [], externalLinks: [], ...more,
});

describe("TitleDetails", () => {
  it("shows the cast and the technical sheet", () => {
    render(<TitleDetails item={item({ cast: [{ name: "Zendaya", role: "Chani" }], facts: [{ label: "Réalisation", value: "Denis Villeneuve" }] })} />);
    expect(screen.getByRole("heading", { name: "Distribution" })).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("ZendayaChani");
    expect(screen.getByRole("definition")).toHaveTextContent("Denis Villeneuve");
  });

  it("falls back to initials when the photo does not load", () => {
    const { container } = render(<TitleDetails item={item({ cast: [{ name: "Timothée Chalamet", photo: "https://img/x.jpg" }] })} />);
    fireEvent.error(container.querySelector("img")!);
    expect(screen.getByText("TC")).toBeInTheDocument();
  });

  it("shows nothing for a sheet saved without these", () => {
    const { container } = render(<TitleDetails item={item({})} />);
    expect(container).toBeEmptyDOMElement();
  });
});
