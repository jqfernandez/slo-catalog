import {
  serviceLevelObjectivesClient,
  type Slo,
} from "@dynatrace-sdk/client-service-level-objectives";
import { applyEdits, type SloEdits } from "./model";

const PAGE_SIZE = 500;

/** Fetches every SLO, following `nextPageKey` until the last page. */
export async function fetchAllSlos(abortSignal?: AbortSignal): Promise<Slo[]> {
  const slos: Slo[] = [];
  let pageKey: string | undefined;
  do {
    const page = await serviceLevelObjectivesClient.getSlos(
      pageKey
        ? { pageKey, abortSignal }
        : { pageSize: PAGE_SIZE, sort: "name", abortSignal },
    );
    slos.push(...page.slos);
    pageKey = page.nextPageKey ?? undefined;
  } while (pageKey);
  return slos;
}

/**
 * Applies the edits and saves the SLO. Uses the version the user was looking
 * at for optimistic locking, so concurrent changes surface as a conflict
 * instead of being overwritten. Returns the SLO as stored afterwards.
 */
export async function saveSloEdits(slo: Slo, edits: SloEdits): Promise<Slo> {
  await serviceLevelObjectivesClient.updateSlo({
    id: slo.id,
    optimisticLockingVersion: slo.version,
    body: applyEdits(slo, edits),
  });
  return serviceLevelObjectivesClient.getSloById({ id: slo.id });
}

/** Maps SDK errors to a message that is meaningful to catalog users. */
export function describeSaveError(error: unknown): string {
  const name = error instanceof Error ? error.name : undefined;
  switch (name) {
    case "Conflict":
      return "Someone else changed this SLO in the meantime. Reload the catalog and try again.";
    case "Forbidden":
      return "You don't have permission to edit SLOs (slo:slos:write).";
    case "NotFound":
      return "This SLO no longer exists.";
    case "BadRequest":
      return `The SLO service rejected the change: ${(error as Error).message}`;
    default:
      return error instanceof Error ? error.message : "Saving the SLO failed.";
  }
}
