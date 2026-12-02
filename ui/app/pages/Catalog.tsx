import React, { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@dynatrace/strato-components/buttons";
import {
  EmptyState,
  MessageContainer,
  ProgressCircle,
} from "@dynatrace/strato-components/content";
import {
  FormField,
  Label,
  SearchInput,
  Select,
} from "@dynatrace/strato-components/forms";
import { Flex, Grid, PageLayout } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Header } from "../components/Header";
import { SloDetails } from "../components/SloDetails";
import { SloTile } from "../components/SloTile";
import {
  collectAppIds,
  filterByAppIds,
  filterBySearch,
  type SloEdits,
} from "../slo/model";
import { describeSaveError } from "../slo/sloApi";
import { useSloCatalog } from "../slo/useSloCatalog";

/** Selected app IDs are kept in the URL (`?appid=a&appid=b`) so filtered views can be shared. */
export const APP_ID_PARAM = "appid";

export const Catalog = () => {
  const { entries, isLoading, error, reload, save } = useSloCatalog();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | undefined>();

  const selectedAppIds = searchParams.getAll(APP_ID_PARAM);
  const availableAppIds = useMemo(() => {
    // Keep app IDs from the URL selectable even if no SLO currently has them.
    const ids = new Set([...collectAppIds(entries), ...selectedAppIds]);
    return [...ids].sort((a, b) => a.localeCompare(b));
  }, [entries, selectedAppIds]);

  const visibleEntries = useMemo(
    () => filterBySearch(filterByAppIds(entries, selectedAppIds), search),
    [entries, selectedAppIds, search],
  );

  const selectedEntry = entries.find((entry) => entry.id === selectedId);

  const setSelectedAppIds = (appIds: string[]) => {
    setSearchParams(
      (params) => {
        params.delete(APP_ID_PARAM);
        appIds.forEach((id) => params.append(APP_ID_PARAM, id));
        return params;
      },
      { replace: true },
    );
  };

  const handleSave = async (edits: SloEdits) => {
    if (!selectedEntry) return;
    try {
      await save(selectedEntry, edits);
    } catch (err) {
      throw new Error(describeSaveError(err), { cause: err });
    }
  };

  return (
    <PageLayout>
      <PageLayout.Header>
        <Header />
      </PageLayout.Header>
      <PageLayout.Content>
        <Flex flexDirection="column" gap={16} padding={24}>
          <Heading level={1}>SLO catalog</Heading>

          <Flex gap={16} alignItems="flex-end" flexWrap="wrap">
            <FormField style={{ minWidth: 280 }}>
              <Label>App IDs</Label>
              <Select
                multiple
                name="app-ids"
                value={selectedAppIds}
                onChange={(value) => setSelectedAppIds(value ?? [])}
              >
                <Select.Trigger placeholder="All apps" />
                <Select.Filter />
                <Select.Content>
                  {availableAppIds.map((appId) => (
                    <Select.Option key={appId} value={appId}>
                      {appId}
                    </Select.Option>
                  ))}
                </Select.Content>
              </Select>
            </FormField>
            <FormField style={{ minWidth: 240 }}>
              <Label>Search</Label>
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="SLO name or app ID"
              />
            </FormField>
            <Button onClick={reload} disabled={isLoading}>
              Reload
            </Button>
          </Flex>

          {error ? (
            <MessageContainer variant="critical">
              <MessageContainer.Title>Couldn't load SLOs</MessageContainer.Title>
              <MessageContainer.Description>{error.message}</MessageContainer.Description>
              <MessageContainer.Actions>
                <Button onClick={reload}>Retry</Button>
              </MessageContainer.Actions>
            </MessageContainer>
          ) : isLoading ? (
            <Flex justifyContent="center" padding={32}>
              <ProgressCircle aria-label="Loading SLOs" />
            </Flex>
          ) : visibleEntries.length === 0 ? (
            <EmptyState>
              <EmptyState.Title>No SLOs found</EmptyState.Title>
              <EmptyState.Details>
                {entries.length === 0
                  ? "There are no SLOs in this environment yet."
                  : "No SLOs match the selected app IDs or search."}
              </EmptyState.Details>
            </EmptyState>
          ) : (
            <>
              <Text textStyle="small">
                Showing {visibleEntries.length} of {entries.length} SLOs
              </Text>
              <Grid
                gap={16}
                gridTemplateColumns="repeat(auto-fill, minmax(280px, 1fr))"
              >
                {visibleEntries.map((entry) => (
                  <SloTile
                    key={entry.id}
                    entry={entry}
                    selected={entry.id === selectedId}
                    onSelect={setSelectedId}
                  />
                ))}
              </Grid>
            </>
          )}
        </Flex>
      </PageLayout.Content>
      <PageLayout.Details
        collapsed={!selectedEntry}
        onCollapsedChange={(collapsed) => {
          if (collapsed) setSelectedId(undefined);
        }}
        defaultWidth="30%"
        label="Resize SLO details"
      >
        {selectedEntry && (
          <Flex flexDirection="column" gap={16} padding={16}>
            <Flex alignItems="baseline" justifyContent="space-between" gap={8}>
              <Heading level={3} as="h2">
                {selectedEntry.name}
              </Heading>
              <PageLayout.Details.ControlBar />
            </Flex>
            <SloDetails
              key={selectedEntry.id}
              entry={selectedEntry}
              onSave={handleSave}
            />
          </Flex>
        )}
      </PageLayout.Details>
    </PageLayout>
  );
};
