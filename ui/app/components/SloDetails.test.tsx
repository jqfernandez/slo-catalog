import React from "react";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders as render } from "../../test/render";
import userEvent from "@testing-library/user-event";
import { makeSlo } from "../../test/fixtures";
import { toCatalogEntry } from "../slo/model";
import { SloDetails } from "./SloDetails";

const entry = toCatalogEntry(
  makeSlo({
    id: "slo-42",
    description: "Measured at the edge.\nPaged to #checkout-oncall.",
    tags: ["appid:checkout", "appid:payments", "latency_ms:300", "team:payments"],
  }),
);

async function setNumber(label: string, value: string) {
  const input = screen.getByRole("textbox", { name: label });
  await userEvent.clear(input);
  if (value) await userEvent.type(input, value);
}

describe("SloDetails", () => {
  it("shows notes, targets and metadata", () => {
    render(<SloDetails entry={entry} onSave={vi.fn()} />);

    expect(screen.getByText(/Measured at the edge\./)).toHaveTextContent(
      "Paged to #checkout-oncall.",
    );
    expect(screen.getByText("99.5%")).toBeInTheDocument();
    expect(screen.getByText("99.8%")).toBeInTheDocument();
    expect(screen.getByText("28 days")).toBeInTheDocument();
    expect(screen.getByText("300 ms")).toBeInTheDocument();
    expect(screen.getByText("payments")).toBeInTheDocument();
    expect(screen.getByText("team:payments")).toBeInTheDocument();
    expect(screen.getByText("slo-42")).toBeInTheDocument();
  });

  it("says when there are no notes", () => {
    render(
      <SloDetails entry={toCatalogEntry(makeSlo({ description: undefined }))} onSave={vi.fn()} />,
    );
    expect(screen.getByText("No notes for this SLO.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add notes" })).toBeInTheDocument();
  });

  it("edits notes, prefilled with the current description", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<SloDetails entry={entry} onSave={onSave} />);

    await userEvent.click(screen.getByRole("button", { name: "Edit notes" }));
    const notes = screen.getByRole("textbox", { name: "Notes" });
    expect(notes).toHaveValue("Measured at the edge.\nPaged to #checkout-oncall.");

    await userEvent.clear(notes);
    await userEvent.type(notes, "Owner: payments{Enter}Runbook: go/checkout");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledWith({ notes: "Owner: payments\nRunbook: go/checkout" });
    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Notes" })).not.toBeInTheDocument();
  });

  it("adds notes to an SLO without a description", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <SloDetails entry={toCatalogEntry(makeSlo({ description: undefined }))} onSave={onSave} />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Add notes" }));
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue("");
    await userEvent.type(screen.getByRole("textbox", { name: "Notes" }), "First note");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledWith({ notes: "First note" });
  });

  it("discards note edits on cancel and keeps the targets editor separate", async () => {
    const onSave = vi.fn();
    render(<SloDetails entry={entry} onSave={onSave} />);

    await userEvent.click(screen.getByRole("button", { name: "Edit notes" }));
    expect(screen.queryByRole("textbox", { name: "Target percentage" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Notes" }), " extra");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/Measured at the edge\./)).not.toHaveTextContent("extra");
  });

  it("shows note save failures and keeps the draft", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("No permission"));
    render(<SloDetails entry={entry} onSave={onSave} />);

    await userEvent.click(screen.getByRole("button", { name: "Edit notes" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Notes" }), " draft");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("No permission")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue(
      "Measured at the edge.\nPaged to #checkout-oncall. draft",
    );
  });

  it("saves edited target and latency", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<SloDetails entry={entry} onSave={onSave} />);

    await userEvent.click(screen.getByRole("button", { name: "Edit targets" }));
    expect(screen.getByRole("textbox", { name: "Target percentage" })).toHaveValue("99.5");
    expect(screen.getByRole("textbox", { name: "Latency target" })).toHaveValue("300");

    await setNumber("Target percentage", "99.25");
    await setNumber("Latency target", "450");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledWith({ targetPercentage: 99.25, latencyTargetMs: 450 });
    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("clears the latency target when the field is emptied", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<SloDetails entry={entry} onSave={onSave} />);

    await userEvent.click(screen.getByRole("button", { name: "Edit targets" }));
    await setNumber("Latency target", "");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledWith({ targetPercentage: 99.5, latencyTargetMs: null });
  });

  it("blocks invalid edits without calling onSave", async () => {
    const onSave = vi.fn();
    render(<SloDetails entry={entry} onSave={onSave} />);

    await userEvent.click(screen.getByRole("button", { name: "Edit targets" }));
    await setNumber("Target percentage", "99.9");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      screen.getByText("Target percentage must be below the warning threshold (99.8%)."),
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows save failures and stays in edit mode", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("Someone else changed this SLO."));
    render(<SloDetails entry={entry} onSave={onSave} />);

    await userEvent.click(screen.getByRole("button", { name: "Edit targets" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Someone else changed this SLO.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Target percentage" })).toBeInTheDocument();
  });

  it("discards edits on cancel", async () => {
    const onSave = vi.fn();
    render(<SloDetails entry={entry} onSave={onSave} />);

    await userEvent.click(screen.getByRole("button", { name: "Edit targets" }));
    await setNumber("Target percentage", "90");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("99.5%")).toBeInTheDocument();
  });
});
