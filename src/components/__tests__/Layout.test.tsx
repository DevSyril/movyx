import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Layout } from "../Layout";

describe("Layout", () => {
  it("renders Content with children", () => {
    render(
      <MemoryRouter>
        <Layout>Test Content</Layout>
      </MemoryRouter>,
    );
    expect(screen.getByText("Test Content")).toBeInTheDocument();
  });

  it("renders Sider with Nav menu", () => {
    render(
      <MemoryRouter>
        <Layout>Test Content</Layout>
      </MemoryRouter>,
    );
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("renders Brand in Sider", () => {
    render(
      <MemoryRouter>
        <Layout>Test Content</Layout>
      </MemoryRouter>,
    );
    expect(screen.getByText("Movyx")).toBeInTheDocument();
  });
});
