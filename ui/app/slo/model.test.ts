import { describe, expect, it } from "vitest";
import { makeSlo } from "../../test/fixtures";
import {
  applyEdits,
  collectAppIds,
  filterByAppIds,
  filterBySearch,
  formatLatency,
  formatPercentage,
  formatWindow,
  parseLatencyMs,
  parseTag,
  toCatalogEntry,
  validateEdits,
} from "./model";

describe("parseTag", () => {
  it("splits key and value on the first colon", () => {
    expect(parseTag("appid:checkout")).toEqual({ key: "appid", value: "checkout" });
    expect(parseTag("url:https://x")).toEqual({ key: "url", value: "https://x" });
  });

  it("returns plain tags without a value", () => {
    expect(parseTag("critical")).toEqual({ key: "critical", value: undefined });
  });

  it("respects escaped colons", () => {
    expect(parseTag("a\\:b:c")).toEqual({ key: "a:b", value: "c" });
    expect(parseTag("a\\:b")).toEqual({ key: "a:b", value: undefined });
  });

  it("trims whitespace", () => {
    expect(parseTag(" appid : checkout ")).toEqual({ key: "appid", value: "checkout" });
  });
});

describe("parseLatencyMs", () => {
  it.each([
    ["300", 300],
    ["300ms", 300],
    ["250 MS", 250],
    ["12.5", 12.5],
  ])("parses %s", (input, expected) => {
    expect(parseLatencyMs(input)).toBe(expected);
  });

  it.each([undefined, "", "fast", "3s", "-5"])("rejects %s", (input) => {
    expect(parseLatencyMs(input)).toBeUndefined();
  });
});

describe("formatWindow", () => {
  it.each([
    ["now-28d", "28 days"],
    ["now-1d", "1 day"],
    ["now-1w@w", "1 week"],
    ["now-30d@d", "30 days"],
    ["now-24h", "24 hours"],
    ["now-3M", "3 months"],
  ])("formats rolling window %s", (timeframeFrom, expected) => {
    expect(formatWindow({ timeframeFrom, target: 99 })).toBe(expected);
  });

  it("treats a missing timeframeTo as now", () => {
    expect(formatWindow({ timeframeFrom: "now-7d", timeframeTo: "now", target: 99 })).toBe(
      "7 days",
    );
  });

  it("shows fixed timeframes as a range", () => {
    expect(
      formatWindow({
        timeframeFrom: "2026-01-01T00:00:00Z",
        timeframeTo: "2026-02-01T00:00:00Z",
        target: 99,
      }),
    ).toBe("2026-01-01T00:00:00Z – 2026-02-01T00:00:00Z");
  });

  it("handles missing criteria", () => {
    expect(formatWindow(undefined)).toBe("—");
  });
});

describe("toCatalogEntry", () => {
  it("maps SLO fields and tag conventions", () => {
    const slo = makeSlo({
      id: "abc",
      name: "Checkout availability",
      tags: ["appid:checkout", "APPID:payments", "appid:checkout", "latency_ms:250", "team:pay"],
    });
    const entry = toCatalogEntry(slo);
    expect(entry).toMatchObject({
      id: "abc",
      name: "Checkout availability",
      appIds: ["checkout", "payments"],
      targetPercentage: 99.5,
      warningPercentage: 99.8,
      window: "28 days",
      latencyTargetMs: 250,
      notes: "Owned by the checkout team.",
      otherTags: ["team:pay"],
    });
    expect(entry.slo).toBe(slo);
  });

  it("handles SLOs without tags, description or criteria", () => {
    const entry = toCatalogEntry(
      makeSlo({ tags: undefined, description: "   ", criteria: [] }),
    );
    expect(entry.appIds).toEqual([]);
    expect(entry.latencyTargetMs).toBeUndefined();
    expect(entry.notes).toBeUndefined();
    expect(entry.targetPercentage).toBeUndefined();
    expect(entry.window).toBe("—");
  });
});

describe("filtering", () => {
  const entries = [
    toCatalogEntry(makeSlo({ name: "Checkout latency", tags: ["appid:checkout"] })),
    toCatalogEntry(makeSlo({ name: "Payment success", tags: ["appid:payments"] })),
    toCatalogEntry(makeSlo({ name: "Shared gateway", tags: ["appid:checkout", "appid:gateway"] })),
    toCatalogEntry(makeSlo({ name: "Untagged", tags: [] })),
  ];

  it("collects distinct sorted app IDs", () => {
    expect(collectAppIds(entries)).toEqual(["checkout", "gateway", "payments"]);
  });

  it("returns everything when no app ID is selected", () => {
    expect(filterByAppIds(entries, [])).toHaveLength(4);
  });

  it("filters by a single app ID", () => {
    expect(filterByAppIds(entries, ["checkout"]).map((e) => e.name)).toEqual([
      "Checkout latency",
      "Shared gateway",
    ]);
  });

  it("filters by a group of app IDs", () => {
    expect(filterByAppIds(entries, ["payments", "gateway"]).map((e) => e.name)).toEqual([
      "Payment success",
      "Shared gateway",
    ]);
  });

  it("searches name and app ID case-insensitively", () => {
    expect(filterBySearch(entries, "PAYMENT").map((e) => e.name)).toEqual(["Payment success"]);
    expect(filterBySearch(entries, "gateway").map((e) => e.name)).toEqual(["Shared gateway"]);
    expect(filterBySearch(entries, "  ")).toHaveLength(4);
  });
});

describe("validateEdits", () => {
  const entry = toCatalogEntry(makeSlo());

  it("accepts valid edits", () => {
    expect(validateEdits(entry, { targetPercentage: 99, latencyTargetMs: 200 })).toEqual([]);
    expect(validateEdits(entry, { targetPercentage: 99, latencyTargetMs: null })).toEqual([]);
  });

  it.each([0, -1, 100.1, Number.NaN])("rejects target %s", (targetPercentage) => {
    expect(validateEdits(entry, { targetPercentage, latencyTargetMs: 200 })).toHaveLength(1);
  });

  it("requires the target to stay below the warning threshold", () => {
    expect(validateEdits(entry, { targetPercentage: 99.8, latencyTargetMs: 200 })).toEqual([
      "Target percentage must be below the warning threshold (99.8%).",
    ]);
  });

  it("allows 100% when there is no warning threshold", () => {
    const noWarning = toCatalogEntry(
      makeSlo({ criteria: [{ timeframeFrom: "now-7d", target: 99 }] }),
    );
    expect(validateEdits(noWarning, { targetPercentage: 100, latencyTargetMs: null })).toEqual(
      [],
    );
  });

  it("only validates the fields being edited", () => {
    // Existing target sits above the warning threshold, which would fail if re-validated.
    const odd = toCatalogEntry(
      makeSlo({ criteria: [{ timeframeFrom: "now-7d", target: 99.9, warning: 99 }] }),
    );
    expect(validateEdits(odd, { notes: "Just updating notes" })).toEqual([]);
    expect(validateEdits(toCatalogEntry(makeSlo({ criteria: [] })), { notes: "" })).toEqual([]);
  });

  it.each([0, -10, Number.NaN])("rejects latency %s", (latencyTargetMs) => {
    expect(validateEdits(entry, { targetPercentage: 99, latencyTargetMs })).toEqual([
      "Latency target must be a positive number of milliseconds.",
    ]);
  });
});

describe("applyEdits", () => {
  it("updates the primary target and latency tag, keeping everything else", () => {
    const slo = makeSlo({
      externalId: "ext-1",
      criteria: [
        { timeframeFrom: "now-28d", target: 99.5, warning: 99.8 },
        { timeframeFrom: "now-7d", target: 99 },
      ],
      tags: ["appid:checkout", "LATENCY_MS:300", "team:payments"],
    });

    const config = applyEdits(slo, { targetPercentage: 99.1, latencyTargetMs: 450 });

    expect(config).toEqual({
      name: slo.name,
      description: slo.description,
      customSli: slo.customSli,
      externalId: "ext-1",
      criteria: [
        { timeframeFrom: "now-28d", target: 99.1, warning: 99.8 },
        { timeframeFrom: "now-7d", target: 99 },
      ],
      tags: ["appid:checkout", "team:payments", "latency_ms:450"],
    });
    expect(config).not.toHaveProperty("id");
    expect(config).not.toHaveProperty("version");
    // The original SLO must not be mutated.
    expect(slo.criteria[0].target).toBe(99.5);
    expect(slo.tags).toContain("LATENCY_MS:300");
  });

  it("adds a latency tag when there was none", () => {
    const config = applyEdits(makeSlo({ tags: undefined }), {
      targetPercentage: 99,
      latencyTargetMs: 120,
    });
    expect(config.tags).toEqual(["latency_ms:120"]);
  });

  it("removes the latency tag when cleared", () => {
    const config = applyEdits(makeSlo(), { targetPercentage: 99, latencyTargetMs: null });
    expect(config.tags).toEqual(["appid:checkout", "team:payments"]);
  });

  it("saves notes as the description and leaves targets untouched", () => {
    const slo = makeSlo();
    const config = applyEdits(slo, { notes: "  Runbook: go/checkout-slo\nOwner: payments  " });

    expect(config.description).toBe("Runbook: go/checkout-slo\nOwner: payments");
    expect(config.criteria).toEqual(slo.criteria);
    expect(config.tags).toEqual(slo.tags);
  });

  it("removes the description when notes are blank", () => {
    const config = applyEdits(makeSlo(), { notes: "   \n " });
    expect(config).not.toHaveProperty("description");
  });

  it("keeps the description when notes aren't edited", () => {
    const slo = makeSlo({ description: "Keep me" });
    expect(applyEdits(slo, { targetPercentage: 99 }).description).toBe("Keep me");
  });

  it("leaves tags untouched when latency isn't edited", () => {
    const untagged = applyEdits(makeSlo({ tags: undefined }), { notes: "x" });
    expect(untagged).not.toHaveProperty("tags");
  });

  it("keeps sliReference-based SLOs on their template", () => {
    const sliReference = { templateId: "tpl-1", variables: [{ name: "services", value: "x" }] };
    const config = applyEdits(makeSlo({ customSli: undefined, sliReference }), {
      targetPercentage: 99,
      latencyTargetMs: null,
    });
    expect(config.sliReference).toEqual(sliReference);
    expect(config).not.toHaveProperty("customSli");
  });
});

describe("formatters", () => {
  it("formats values and missing values", () => {
    expect(formatPercentage(99.95)).toBe("99.95%");
    expect(formatPercentage(undefined)).toBe("—");
    expect(formatLatency(300)).toBe("300 ms");
    expect(formatLatency(undefined)).toBe("—");
  });
});
