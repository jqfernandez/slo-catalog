import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  ServiceLevelObjectivesClient,
  Slo,
} from "@dynatrace-sdk/client-service-level-objectives";
import { makeSlo } from "../../test/fixtures";
import { renderWithProviders } from "../../test/render";
import { Catalog } from "./Catalog";

// Standalone mock functions (not class methods), so passing them to expect()
// doesn't trip @typescript-eslint/unbound-method.
const client = vi.hoisted(() => ({
  getSlos: vi.fn<ServiceLevelObjectivesClient["getSlos"]>(),
  getSloById: vi.fn<ServiceLevelObjectivesClient["getSloById"]>(),
  updateSlo: vi.fn<ServiceLevelObjectivesClient["updateSlo"]>(),
}));

vi.mock("@dynatrace-sdk/client-service-level-objectives", () => ({
  serviceLevelObjectivesClient: client,
}));

const checkout = makeSlo({
  id: "checkout-avail",
  version: "1",
  name: "Checkout availability",
  description: "Covers POST /checkout only.",
  tags: ["appid:checkout", "latency_ms:300"],
});
const payments = makeSlo({
  id: "payments-success",
  version: "1",
  name: "Payments success rate",
  criteria: [{ timeframeFrom: "now-7d", target: 99.9 }],
  tags: ["appid:payments", "latency_ms:500"],
});
const gateway = makeSlo({
  id: "gateway-latency",
  version: "1",
  name: "Gateway latency",
  tags: ["appid:gateway"],
});

function serve(slos: Slo[]) {
  client.getSlos.mockResolvedValue({ totalCount: slos.length, slos });
}

function tile(name: string) {
  return screen.getByRole("button", { name: `SLO ${name}` });
}

function tileNames() {
  return screen
    .queryAllByRole("button", { name: /^SLO / })
    .map((element) => element.getAttribute("aria-label")?.replace(/^SLO /, ""));
}

beforeEach(() => {
  vi.resetAllMocks();
  serve([checkout, payments, gateway]);
});

describe("Catalog", () => {
  it("shows every SLO as a tile", async () => {
    renderWithProviders(<Catalog />);

    expect(await screen.findByText("Showing 3 of 3 SLOs")).toBeInTheDocument();
    expect(tileNames()).toEqual([
      "Checkout availability",
      "Payments success rate",
      "Gateway latency",
    ]);
    expect(tile("Payments success rate")).toHaveTextContent("99.9%");
    expect(tile("Payments success rate")).toHaveTextContent("7 days");
    expect(tile("Payments success rate")).toHaveTextContent("500 ms");
  });

  it("filters by a group of app IDs from the URL", async () => {
    renderWithProviders(<Catalog />, { route: "/?appid=payments&appid=gateway" });

    expect(await screen.findByText("Showing 2 of 3 SLOs")).toBeInTheDocument();
    expect(tileNames()).toEqual(["Payments success rate", "Gateway latency"]);
  });

  it("shows an empty state when no SLO matches", async () => {
    renderWithProviders(<Catalog />, { route: "/?appid=unknown-app" });

    expect(await screen.findByText("No SLOs found")).toBeInTheDocument();
    expect(
      screen.getByText("No SLOs match the selected app IDs or search."),
    ).toBeInTheDocument();
  });

  it("filters by search text", async () => {
    renderWithProviders(<Catalog />);
    await screen.findByText("Showing 3 of 3 SLOs");

    await userEvent.type(screen.getByPlaceholderText("SLO name or app ID"), "gate");

    expect(tileNames()).toEqual(["Gateway latency"]);
  });

  it("opens the details sidebar with notes when a tile is selected", async () => {
    renderWithProviders(<Catalog />);
    await screen.findByText("Showing 3 of 3 SLOs");

    await userEvent.click(tile("Checkout availability"));

    expect(
      screen.getByRole("heading", { name: "Checkout availability", level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Covers POST /checkout only.")).toBeInTheDocument();
    expect(tile("Checkout availability")).toHaveAttribute("aria-pressed", "true");
  });

  it("saves edits and updates the tile", async () => {
    const stored: Slo = {
      ...checkout,
      version: "2",
      criteria: [{ ...checkout.criteria[0], target: 99.25 }],
      tags: ["appid:checkout", "latency_ms:250"],
    };
    client.updateSlo.mockResolvedValue(undefined);
    client.getSloById.mockResolvedValue(stored);

    renderWithProviders(<Catalog />);
    await screen.findByText("Showing 3 of 3 SLOs");
    await userEvent.click(tile("Checkout availability"));

    await userEvent.click(screen.getByRole("button", { name: "Edit targets" }));
    const target = screen.getByRole("textbox", { name: "Target percentage" });
    const latency = screen.getByRole("textbox", { name: "Latency target" });
    await userEvent.clear(target);
    await userEvent.type(target, "99.25");
    await userEvent.clear(latency);
    await userEvent.type(latency, "250");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
    expect(client.updateSlo).toHaveBeenCalledWith({
      id: "checkout-avail",
      optimisticLockingVersion: "1",
      body: expect.objectContaining({
        criteria: [expect.objectContaining({ target: 99.25 })],
        tags: ["appid:checkout", "latency_ms:250"],
      }) as unknown,
    });
    const updatedTile = tile("Checkout availability");
    expect(updatedTile).toHaveTextContent("99.25%");
    expect(updatedTile).toHaveTextContent("250 ms");
  });

  it("saves notes to the SLO description", async () => {
    const stored: Slo = { ...checkout, version: "2", description: "New runbook: go/checkout" };
    client.updateSlo.mockResolvedValue(undefined);
    client.getSloById.mockResolvedValue(stored);

    renderWithProviders(<Catalog />);
    await screen.findByText("Showing 3 of 3 SLOs");
    await userEvent.click(tile("Checkout availability"));

    await userEvent.click(screen.getByRole("button", { name: "Edit notes" }));
    const notes = screen.getByRole("textbox", { name: "Notes" });
    await userEvent.clear(notes);
    await userEvent.type(notes, "New runbook: go/checkout");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("New runbook: go/checkout")).toBeInTheDocument();
    expect(client.updateSlo).toHaveBeenCalledWith({
      id: "checkout-avail",
      optimisticLockingVersion: "1",
      body: {
        name: checkout.name,
        description: "New runbook: go/checkout",
        customSli: checkout.customSli,
        criteria: checkout.criteria,
        tags: checkout.tags,
      },
    });
  });

  it("explains a conflicting concurrent edit", async () => {
    const conflict = new Error("version mismatch");
    conflict.name = "Conflict";
    client.updateSlo.mockRejectedValue(conflict);

    renderWithProviders(<Catalog />);
    await screen.findByText("Showing 3 of 3 SLOs");
    await userEvent.click(tile("Gateway latency"));
    await userEvent.click(screen.getByRole("button", { name: "Edit targets" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText(/Someone else changed this SLO in the meantime/),
    ).toBeInTheDocument();
    expect(client.getSloById).not.toHaveBeenCalled();
  });

  it("shows load errors and retries", async () => {
    client.getSlos.mockRejectedValueOnce(new Error("Access denied"));

    renderWithProviders(<Catalog />);

    expect(await screen.findByText("Couldn't load SLOs")).toBeInTheDocument();
    expect(screen.getByText("Access denied")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(screen.getByText("Showing 3 of 3 SLOs")).toBeInTheDocument());
    expect(client.getSlos).toHaveBeenCalledTimes(2);
  });
});
