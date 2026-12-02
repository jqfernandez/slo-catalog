import React from "react";
import { Chip } from "@dynatrace/strato-components/content";
import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import {
  formatLatency,
  formatPercentage,
  type SloCatalogEntry,
} from "../slo/model";

interface SloTileProps {
  entry: SloCatalogEntry;
  selected: boolean;
  onSelect: (id: string) => void;
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <Flex flexDirection="column" gap={2}>
    <Text textStyle="small">{label}</Text>
    <Text textStyle="base-emphasized">{value}</Text>
  </Flex>
);

export const SloTile = ({ entry, selected, onSelect }: SloTileProps) => (
  <Surface
    as="button"
    type="button"
    elevation="raised"
    selected={selected}
    aria-pressed={selected}
    aria-label={`SLO ${entry.name}`}
    onClick={() => onSelect(entry.id)}
    padding={16}
    style={{ textAlign: "left", width: "100%", cursor: "pointer" }}
  >
    <Flex flexDirection="column" gap={12}>
      <Heading level={5} as="h3">
        {entry.name}
      </Heading>
      <Flex gap={4} flexWrap="wrap">
        {entry.appIds.length > 0 ? (
          entry.appIds.map((appId) => (
            <Chip key={appId} size="condensed" color="primary">
              {appId}
            </Chip>
          ))
        ) : (
          <Chip size="condensed">No app ID</Chip>
        )}
      </Flex>
      <Flex gap={24} flexWrap="wrap">
        <Stat label="Target" value={formatPercentage(entry.targetPercentage)} />
        <Stat label="Window" value={entry.window} />
        <Stat label="Latency target" value={formatLatency(entry.latencyTargetMs)} />
      </Flex>
    </Flex>
  </Surface>
);
