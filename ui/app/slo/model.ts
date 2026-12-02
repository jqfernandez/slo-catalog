import type {
  Criteria,
  Slo,
  SloConfig,
} from "@dynatrace-sdk/client-service-level-objectives";

/**
 * Catalog conventions.
 *
 * Platform SLOs have no native "app ID" or "latency target" fields, so the
 * catalog reads them from SLO tags (`key:value`):
 *   - `appid:checkout-api`   → the app the SLO belongs to (repeatable)
 *   - `latency_ms:300`       → latency target in milliseconds
 * Notes are taken from the SLO description.
 */
export const APP_ID_TAG_KEY = "appid";
export const LATENCY_TAG_KEY = "latency_ms";

export interface SloCatalogEntry {
  id: string;
  name: string;
  appIds: string[];
  /** Target percentage of the primary (first) criterion. */
  targetPercentage: number | undefined;
  /** Warning threshold of the primary criterion, if any. */
  warningPercentage: number | undefined;
  /** Human-readable evaluation window of the primary criterion. */
  window: string;
  latencyTargetMs: number | undefined;
  notes: string | undefined;
  /** Tags that are not part of the catalog conventions above. */
  otherTags: string[];
  slo: Slo;
}

/** Fields to change. Omitted fields are left as they are on the SLO. */
export interface SloEdits {
  targetPercentage?: number;
  /** `null` removes the latency target. */
  latencyTargetMs?: number | null;
  /** Stored as the SLO description. Blank removes it. */
  notes?: string;
}

interface ParsedTag {
  key: string;
  value: string | undefined;
}

/**
 * Splits a tag on its first unescaped colon. A literal colon can be escaped
 * as `\:` (Dynatrace SLO tag convention).
 */
export function parseTag(tag: string): ParsedTag {
  for (let i = 0; i < tag.length; i++) {
    if (tag[i] === "\\") {
      i++; // skip escaped character
    } else if (tag[i] === ":") {
      return {
        key: unescapeTag(tag.slice(0, i)).trim(),
        value: unescapeTag(tag.slice(i + 1)).trim(),
      };
    }
  }
  return { key: unescapeTag(tag).trim(), value: undefined };
}

function unescapeTag(part: string): string {
  return part.replace(/\\(.)/g, "$1");
}

function tagKeyMatches(tag: string, key: string): boolean {
  return parseTag(tag).key.toLowerCase() === key.toLowerCase();
}

/** Parses `300`, `300ms` or `300 ms` into a number of milliseconds. */
export function parseLatencyMs(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const match = /^(\d+(?:\.\d+)?)\s*(?:ms)?$/i.exec(value.trim());
  if (!match) return undefined;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : undefined;
}

const UNIT_NAMES: Record<string, [string, string]> = {
  s: ["second", "seconds"],
  m: ["minute", "minutes"],
  h: ["hour", "hours"],
  d: ["day", "days"],
  w: ["week", "weeks"],
  M: ["month", "months"],
  q: ["quarter", "quarters"],
  y: ["year", "years"],
};

function formatTimeExpression(expression: string): string | undefined {
  // e.g. "now-28d", "now-1w@w", "now-30d@d"
  const match = /^now-(\d+)([smhdwMqy])(?:@\w+)?$/.exec(expression.trim());
  if (!match) return undefined;
  const amount = Number(match[1]);
  const [singular, plural] = UNIT_NAMES[match[2]];
  return `${amount} ${amount === 1 ? singular : plural}`;
}

/** Turns an SLO criterion timeframe into a readable window, e.g. "28 days". */
export function formatWindow(criteria: Criteria | undefined): string {
  if (!criteria) return "—";
  const to = criteria.timeframeTo?.trim();
  const isRollingToNow = to === undefined || to === "" || to === "now";
  const relative = formatTimeExpression(criteria.timeframeFrom);
  if (relative && isRollingToNow) return relative;
  return `${criteria.timeframeFrom} – ${to ?? "now"}`;
}

export function toCatalogEntry(slo: Slo): SloCatalogEntry {
  const appIds: string[] = [];
  const otherTags: string[] = [];
  let latencyTargetMs: number | undefined;

  for (const tag of slo.tags ?? []) {
    const { key, value } = parseTag(tag);
    if (key.toLowerCase() === APP_ID_TAG_KEY && value) {
      if (!appIds.includes(value)) appIds.push(value);
    } else if (key.toLowerCase() === LATENCY_TAG_KEY) {
      latencyTargetMs = parseLatencyMs(value);
    } else {
      otherTags.push(tag);
    }
  }

  const primary = slo.criteria[0] as Criteria | undefined;
  const notes = slo.description?.trim();

  return {
    id: slo.id,
    name: slo.name,
    appIds,
    targetPercentage: primary?.target,
    warningPercentage: primary?.warning,
    window: formatWindow(primary),
    latencyTargetMs,
    notes: notes ? notes : undefined,
    otherTags,
    slo,
  };
}

/** Returns all distinct app IDs, sorted alphabetically. */
export function collectAppIds(entries: SloCatalogEntry[]): string[] {
  const ids = new Set<string>();
  entries.forEach((entry) => entry.appIds.forEach((id) => ids.add(id)));
  return [...ids].sort((a, b) => a.localeCompare(b));
}

/**
 * Keeps entries that belong to at least one of the selected app IDs.
 * An empty selection matches everything.
 */
export function filterByAppIds(
  entries: SloCatalogEntry[],
  selectedAppIds: string[],
): SloCatalogEntry[] {
  if (selectedAppIds.length === 0) return entries;
  const selected = new Set(selectedAppIds);
  return entries.filter((entry) => entry.appIds.some((id) => selected.has(id)));
}

/** Case-insensitive match on SLO name or app ID. */
export function filterBySearch(
  entries: SloCatalogEntry[],
  search: string,
): SloCatalogEntry[] {
  const term = search.trim().toLowerCase();
  if (!term) return entries;
  return entries.filter(
    (entry) =>
      entry.name.toLowerCase().includes(term) ||
      entry.appIds.some((id) => id.toLowerCase().includes(term)),
  );
}

/** Returns a list of human-readable problems; empty means valid. */
export function validateEdits(entry: SloCatalogEntry, edits: SloEdits): string[] {
  const errors: string[] = [];
  const { targetPercentage, latencyTargetMs } = edits;

  if (targetPercentage !== undefined) {
    if (
      !Number.isFinite(targetPercentage) ||
      targetPercentage <= 0 ||
      targetPercentage > 100
    ) {
      errors.push("Target percentage must be greater than 0 and at most 100.");
    } else if (
      entry.warningPercentage !== undefined &&
      targetPercentage >= entry.warningPercentage
    ) {
      errors.push(
        `Target percentage must be below the warning threshold (${entry.warningPercentage}%).`,
      );
    }

    if (entry.slo.criteria.length === 0) {
      errors.push("This SLO has no criteria to update.");
    }
  }

  if (
    latencyTargetMs !== undefined &&
    latencyTargetMs !== null &&
    (!Number.isFinite(latencyTargetMs) || latencyTargetMs <= 0)
  ) {
    errors.push("Latency target must be a positive number of milliseconds.");
  }

  return errors;
}

/**
 * Builds the full SLO config for an update request, applying the edits on top
 * of the existing SLO. Everything that isn't edited is preserved as-is.
 */
export function applyEdits(slo: Slo, edits: SloEdits): SloConfig {
  const { targetPercentage, latencyTargetMs, notes } = edits;

  const criteria =
    targetPercentage === undefined
      ? slo.criteria
      : slo.criteria.map((criterion, index) =>
          index === 0 ? { ...criterion, target: targetPercentage } : criterion,
        );

  let tags = slo.tags;
  if (latencyTargetMs !== undefined) {
    tags = (slo.tags ?? []).filter((tag) => !tagKeyMatches(tag, LATENCY_TAG_KEY));
    if (latencyTargetMs !== null) {
      tags.push(`${LATENCY_TAG_KEY}:${latencyTargetMs}`);
    }
  }

  // The update replaces the whole SLO, so leaving out description clears it.
  const description = notes === undefined ? slo.description : notes.trim() || undefined;

  const config: SloConfig = { name: slo.name, criteria };
  if (tags !== undefined) config.tags = tags;
  if (description !== undefined) config.description = description;
  if (slo.customSli !== undefined) config.customSli = slo.customSli;
  if (slo.sliReference !== undefined) config.sliReference = slo.sliReference;
  if (slo.externalId !== undefined) config.externalId = slo.externalId;
  return config;
}

export function formatPercentage(value: number | undefined): string {
  return value === undefined ? "—" : `${value}%`;
}

export function formatLatency(value: number | undefined): string {
  return value === undefined ? "—" : `${value} ms`;
}
