import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Loader } from "./Loader";

describe("Loader", () => {
  it("announces what is loading", () => {
    render(<Loader label="Chargement des soirées…" />);
    expect(screen.getByRole("status")).toHaveTextContent("Chargement des soirées…");
  });
});
