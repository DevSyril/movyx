import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Nav } from "./Nav";

describe("Nav", () => {
  it("exposes a labelled primary navigation", () => {
    render(<MemoryRouter><Nav /></MemoryRouter>);
    expect(screen.getByRole("navigation", { name: /navigation principale/i })).toBeInTheDocument();
  });
});
