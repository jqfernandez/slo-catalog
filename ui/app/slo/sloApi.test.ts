import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServiceLevelObjectivesClient } from "@dynatrace-sdk/client-service-level-objectives";
import { makeSlo } from "../../test/fixtures";
import { describeSaveError, fetchAllSlos, saveSloEdits } from "./sloApi";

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

function namedError(name: string, message = name): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("fetchAllSlos", () => {
  it("follows nextPageKey until the last page", async () => {
    const [a, b, c] = [makeSlo(), makeSlo(), makeSlo()];
    client.getSlos
      .mockResolvedValueOnce({ totalCount: 3, slos: [a, b], nextPageKey: "page-2" })
      .mockResolvedValueOnce({ totalCount: 3, slos: [c] });

    await expect(fetchAllSlos()).resolves.toEqual([a, b, c]);

    expect(client.getSlos).toHaveBeenCalledTimes(2);
    expect(client.getSlos).toHaveBeenNthCalledWith(1, {
      pageSize: 500,
      sort: "name",
      abortSignal: undefined,
    });
    // page-key can't be combined with other paging params
    expect(client.getSlos).toHaveBeenNthCalledWith(2, {
      pageKey: "page-2",
      abortSignal: undefined,
    });
  });

  it("propagates errors", async () => {
    client.getSlos.mockRejectedValueOnce(namedError("Forbidden"));
    await expect(fetchAllSlos()).rejects.toThrow("Forbidden");
  });
});

describe("saveSloEdits", () => {
  it("updates with optimistic locking and returns the stored SLO", async () => {
    const slo = makeSlo({ id: "slo-x", version: "v7" });
    const stored = { ...slo, version: "v8" };
    client.updateSlo.mockResolvedValueOnce(undefined);
    client.getSloById.mockResolvedValueOnce(stored);

    await expect(
      saveSloEdits(slo, { targetPercentage: 99.2, latencyTargetMs: 400 }),
    ).resolves.toBe(stored);

    expect(client.updateSlo).toHaveBeenCalledWith({
      id: "slo-x",
      optimisticLockingVersion: "v7",
      body: expect.objectContaining({
        criteria: [expect.objectContaining({ target: 99.2 })],
        tags: ["appid:checkout", "team:payments", "latency_ms:400"],
      }) as unknown,
    });
    expect(client.getSloById).toHaveBeenCalledWith({ id: "slo-x" });
  });

  it("doesn't refetch when the update fails", async () => {
    client.updateSlo.mockRejectedValueOnce(namedError("Conflict"));
    await expect(
      saveSloEdits(makeSlo(), { targetPercentage: 99, latencyTargetMs: null }),
    ).rejects.toThrow("Conflict");
    expect(client.getSloById).not.toHaveBeenCalled();
  });
});

describe("describeSaveError", () => {
  it.each([
    ["Conflict", /changed this SLO in the meantime/],
    ["Forbidden", /slo:slos:write/],
    ["NotFound", /no longer exists/],
  ])("explains %s", (name, expected) => {
    expect(describeSaveError(namedError(name))).toMatch(expected);
  });

  it("includes the service message for bad requests", () => {
    expect(describeSaveError(namedError("BadRequest", "target too high"))).toBe(
      "The SLO service rejected the change: target too high",
    );
  });

  it("falls back to the error message", () => {
    expect(describeSaveError(new Error("network down"))).toBe("network down");
    expect(describeSaveError("weird")).toBe("Saving the SLO failed.");
  });
});
