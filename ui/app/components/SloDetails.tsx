import React, { useState } from "react";
import { Button } from "@dynatrace/strato-components/buttons";
import {
  Chip,
  CodeSnippet,
  MessageContainer,
} from "@dynatrace/strato-components/content";
import {
  FormField,
  Label,
  NumberInputV2,
  TextArea,
} from "@dynatrace/strato-components/forms";
import { Divider, Flex } from "@dynatrace/strato-components/layouts";
import {
  Heading,
  Paragraph,
  Text,
} from "@dynatrace/strato-components/typography";
import {
  formatLatency,
  formatPercentage,
  formatWindow,
  validateEdits,
  type SloCatalogEntry,
  type SloEdits,
} from "../slo/model";

interface SloDetailsProps {
  entry: SloCatalogEntry;
  /** Persists the edits. Rejects with a user-facing message on failure. */
  onSave: (edits: SloEdits) => Promise<void>;
}

const Field = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <Flex justifyContent="space-between" gap={16}>
    <Text textStyle="small">{label}</Text>
    <Text textStyle="base-emphasized">{value}</Text>
  </Flex>
);

const Section = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <Flex flexDirection="column" gap={8}>
    <Heading level={6} as="h4">
      {title}
    </Heading>
    {children}
  </Flex>
);

/** Edit/save/cancel state for one editable section of the sidebar. */
function useSectionEditor(
  entry: SloCatalogEntry,
  onSave: (edits: SloEdits) => Promise<void>,
) {
  const [isEditing, setIsEditing] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const start = () => {
    setErrors([]);
    setIsSaved(false);
    setIsEditing(true);
  };

  const cancel = () => {
    setErrors([]);
    setIsEditing(false);
  };

  const submit = async (edits: SloEdits) => {
    const validationErrors = validateEdits(entry, edits);
    setErrors(validationErrors);
    if (validationErrors.length > 0) return;

    setIsSaving(true);
    try {
      await onSave(edits);
      setIsEditing(false);
      setIsSaved(true);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : String(error)]);
    } finally {
      setIsSaving(false);
    }
  };

  return { isEditing, errors, isSaving, isSaved, start, cancel, submit };
}

type SectionEditor = ReturnType<typeof useSectionEditor>;

const EditorActions = ({
  editor,
  onSave,
}: {
  editor: SectionEditor;
  onSave: () => void;
}) => (
  <Flex gap={8} justifyContent="flex-end">
    <Button onClick={editor.cancel} disabled={editor.isSaving}>
      Cancel
    </Button>
    <Button
      variant="emphasized"
      color="primary"
      onClick={onSave}
      loading={editor.isSaving}
    >
      Save
    </Button>
  </Flex>
);

const EditorFeedback = ({ editor }: { editor: SectionEditor }) => (
  <>
    {editor.errors.length > 0 && (
      <MessageContainer variant="critical">
        <MessageContainer.Title>Couldn't save changes</MessageContainer.Title>
        <MessageContainer.Description>
          {editor.errors.join(" ")}
        </MessageContainer.Description>
      </MessageContainer>
    )}
    {editor.isSaved && !editor.isEditing && (
      <MessageContainer variant="success">
        <MessageContainer.Description>Changes saved.</MessageContainer.Description>
      </MessageContainer>
    )}
  </>
);

export const SloDetails = ({ entry, onSave }: SloDetailsProps) => {
  const targets = useSectionEditor(entry, onSave);
  const [target, setTarget] = useState<number | null>(null);
  const [latency, setLatency] = useState<number | null>(null);

  const notes = useSectionEditor(entry, onSave);
  const [notesDraft, setNotesDraft] = useState("");

  const editTargets = () => {
    setTarget(entry.targetPercentage ?? null);
    setLatency(entry.latencyTargetMs ?? null);
    targets.start();
  };

  const editNotes = () => {
    setNotesDraft(entry.notes ?? "");
    notes.start();
  };

  const { slo } = entry;

  return (
    <Flex flexDirection="column" gap={24}>
      <Section title="Targets">
        {targets.isEditing ? (
          <Flex flexDirection="column" gap={12}>
            <FormField>
              <Label>Target percentage</Label>
              <NumberInputV2
                aria-label="Target percentage"
                value={target}
                onChange={setTarget}
                min={0}
                max={100}
                step={0.01}
              >
                <NumberInputV2.Suffix>%</NumberInputV2.Suffix>
              </NumberInputV2>
            </FormField>
            <FormField>
              <Label>Latency target</Label>
              <NumberInputV2
                aria-label="Latency target"
                value={latency}
                onChange={setLatency}
                min={1}
                placeholder="Not set"
              >
                <NumberInputV2.Suffix>ms</NumberInputV2.Suffix>
              </NumberInputV2>
            </FormField>
            <EditorActions
              editor={targets}
              onSave={() =>
                void targets.submit({
                  targetPercentage: target ?? Number.NaN,
                  latencyTargetMs: latency,
                })
              }
            />
          </Flex>
        ) : (
          <Flex flexDirection="column" gap={8}>
            <Field label="Target" value={formatPercentage(entry.targetPercentage)} />
            {entry.warningPercentage !== undefined && (
              <Field
                label="Warning"
                value={formatPercentage(entry.warningPercentage)}
              />
            )}
            <Field label="Window" value={entry.window} />
            <Field
              label="Latency target"
              value={formatLatency(entry.latencyTargetMs)}
            />
            <Flex justifyContent="flex-end">
              <Button onClick={editTargets}>Edit targets</Button>
            </Flex>
          </Flex>
        )}
        <EditorFeedback editor={targets} />
      </Section>

      <Divider />

      <Section title="Notes">
        {notes.isEditing ? (
          <Flex flexDirection="column" gap={12}>
            <FormField>
              <Label>Notes</Label>
              <TextArea
                aria-label="Notes"
                value={notesDraft}
                onChange={setNotesDraft}
                rows={6}
                placeholder="Context, owners, runbooks… Saved as the SLO description."
              />
            </FormField>
            <EditorActions
              editor={notes}
              onSave={() => void notes.submit({ notes: notesDraft })}
            />
          </Flex>
        ) : (
          <Flex flexDirection="column" gap={8}>
            {entry.notes ? (
              <Paragraph style={{ whiteSpace: "pre-wrap" }}>{entry.notes}</Paragraph>
            ) : (
              <Text textStyle="small">No notes for this SLO.</Text>
            )}
            <Flex justifyContent="flex-end">
              <Button onClick={editNotes}>
                {entry.notes ? "Edit notes" : "Add notes"}
              </Button>
            </Flex>
          </Flex>
        )}
        <EditorFeedback editor={notes} />
      </Section>

      <Divider />

      <Section title="App IDs">
        <Flex gap={4} flexWrap="wrap">
          {entry.appIds.length > 0 ? (
            entry.appIds.map((appId) => (
              <Chip key={appId} color="primary">
                {appId}
              </Chip>
            ))
          ) : (
            <Text textStyle="small">No app ID tag on this SLO.</Text>
          )}
        </Flex>
      </Section>

      {slo.criteria.length > 1 && (
        <Section title="All criteria">
          {slo.criteria.map((criterion, index) => (
            <Field
              key={index}
              label={formatWindow(criterion)}
              value={formatPercentage(criterion.target)}
            />
          ))}
        </Section>
      )}

      <Section title="Service-level indicator">
        {slo.customSli ? (
          <CodeSnippet language="dql">{slo.customSli.indicator}</CodeSnippet>
        ) : slo.sliReference ? (
          <Text>Template {slo.sliReference.templateId}</Text>
        ) : (
          <Text textStyle="small">Not available.</Text>
        )}
      </Section>

      {entry.otherTags.length > 0 && (
        <Section title="Other tags">
          <Flex gap={4} flexWrap="wrap">
            {entry.otherTags.map((tag) => (
              <Chip key={tag} size="condensed">
                {tag}
              </Chip>
            ))}
          </Flex>
        </Section>
      )}

      <Section title="Identifiers">
        <Field label="SLO ID" value={slo.id} />
        {slo.externalId && <Field label="External ID" value={slo.externalId} />}
      </Section>
    </Flex>
  );
};
