import { useCallback, useEffect, useMemo, useState } from "react";
import type { Slo } from "@dynatrace-sdk/client-service-level-objectives";
import { toCatalogEntry, type SloCatalogEntry, type SloEdits } from "./model";
import { fetchAllSlos, saveSloEdits } from "./sloApi";

export interface SloCatalogState {
  entries: SloCatalogEntry[];
  isLoading: boolean;
  error: Error | undefined;
  reload: () => void;
  /** Saves the edits and replaces the entry with the stored version. Throws on failure. */
  save: (entry: SloCatalogEntry, edits: SloEdits) => Promise<SloCatalogEntry>;
}

export function useSloCatalog(): SloCatalogState {
  const [slos, setSlos] = useState<Slo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | undefined>();
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(undefined);
    fetchAllSlos(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setSlos(result);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  const save = useCallback(
    async (entry: SloCatalogEntry, edits: SloEdits) => {
      const updated = await saveSloEdits(entry.slo, edits);
      setSlos((current) =>
        current.map((slo) => (slo.id === updated.id ? updated : slo)),
      );
      return toCatalogEntry(updated);
    },
    [],
  );

  const entries = useMemo(() => slos.map(toCatalogEntry), [slos]);

  return { entries, isLoading, error, reload, save };
}
