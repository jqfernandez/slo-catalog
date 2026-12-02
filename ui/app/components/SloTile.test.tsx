import React from "react";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders as render } from "../../test/render";
import userEvent from "@testing-library/user-event";
import { makeSlo } from "../../test/fixtures";
import { toCatalogEntry } from "../slo/model";
import { SloTile } from "./SloTile";

describe("SloTile", () => {
  const entry = toCatalogEntry(
    makeSlo({ id: "slo-a", name: "Checkout availability", tags: ["appid:checkout", "latency_ms:300"] }),
  );

  it("shows name, app ID, target, window and latency", () => {
    render(<SloTile entry={entry} selected={false} onSelect={vi.fn()} />);

    const tile = screen.getByRole("button", { name: "SLO Checkout availability" });
    expect(tile).toHaveTextContent("Checkout availability");
    expect(tile).toHaveTextContent("checkout");
    expect(tile).toHaveTextContent("99.5%");
    expect(tile).toHaveTextContent("28 days");
    expect(tile).toHaveTextContent("300 ms");
    expect(tile).toHaveAttribute("aria-pressed", "false");
  });

  it("shows placeholders when values are missing", () => {
    const bare = toCatalogEntry(makeSlo({ name: "Bare", tags: [] }));
    render(<SloTile entry={bare} selected onSelect={vi.fn()} />);

    const tile = screen.getByRole("button", { name: "SLO Bare" });
    expect(tile).toHaveTextContent("No app ID");
    expect(tile).toHaveTextContent("—");
    expect(tile).toHaveAttribute("aria-pressed", "true");
  });

  it("reports selection by SLO ID", async () => {
    const onSelect = vi.fn();
    render(<SloTile entry={entry} selected={false} onSelect={onSelect} />);

    await userEvent.click(screen.getByRole("button", { name: "SLO Checkout availability" }));

    expect(onSelect).toHaveBeenCalledWith("slo-a");
  });
});
