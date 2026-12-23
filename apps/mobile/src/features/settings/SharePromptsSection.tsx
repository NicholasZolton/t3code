import { useGT } from "gt-react-native";
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  planSavedPromptTransfer,
  SAVED_PROMPT_TRANSFER_MODES,
  type SavedPromptTransferMode,
} from "@t3tools/shared/savedPrompts";
import * as Atom from "effect/reactivity/Atom";
import { useState, type ReactNode } from "react";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import * as Dialog from "../../components/ui/Dialog";
import { ListActionRow } from "../../components/ui/ListActionRow";
import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
import { SelectionRow } from "../../components/ui/SelectionRow";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { SettingsSection } from "./components/SettingsSection";
import { useSettingsEnvironmentFilter } from "./settings-environment-filter";

export function SharePromptsSection(): ReactNode {
  const gt = useGT();
  const { availableTargets, selectedTargets } = useSettingsEnvironmentFilter();
  const update = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState<EnvironmentId | null>(null);
  const [mode, setMode] = useState<SavedPromptTransferMode>("copy");
  const [pending, setPending] = useState(false);
  const sources = availableTargets.filter((entry) =>
    selectedTargets.some((target) => target.environmentId !== entry.environmentId),
  );
  const source = sources.find((entry) => entry.environmentId === sourceId);
  const destinations = selectedTargets.filter(
    (target) => target.environmentId !== source?.environmentId,
  );
  const canWrite = useAtomValue(
    Atom.make((get) =>
      destinations.every((target) =>
        get(serverEnvironment.updateSettings.permissionAtom(target.environmentId)),
      ),
    ),
  );
  const writes = destinations.flatMap((target) => {
    if (!source) return [];
    const plan = planSavedPromptTransfer(
      source.serverConfig.settings.savedPrompts,
      target.serverConfig.settings.savedPrompts,
      mode,
    );
    return Object.keys(plan.patch).length > 0 ? [{ ...target, ...plan }] : [];
  });

  const transfer = async (): Promise<void> => {
    if (pending || !canWrite || !source || writes.length === 0) return;
    setPending(true);
    const results = await Promise.all(
      writes.map(async (target) => ({
        label: target.label,
        result: await update({
          environmentId: target.environmentId,
          input: { patch: { savedPrompts: target.patch } },
        }),
      })),
    ).catch((error: unknown) => {
      Dialog.alert(gt`Prompts not saved`, error instanceof Error ? error.message : gt`Try again.`);
      return null;
    });
    setPending(false);
    if (results === null) return;
    const failed = results.filter(({ result }) => result._tag !== "Success");
    const saved = results.filter(({ result }) => result._tag === "Success");
    if (failed.length > 0) {
      Dialog.alert(
        gt`Prompts not saved`,
        [
          gt`Could not save on ${{ destinations: failed.map(({ label }) => label).join(", ") }}.`,
          ...(saved.length > 0
            ? [gt`Saved on ${{ destinations: saved.map(({ label }) => label).join(", ") }}.`]
            : []),
        ].join(" "),
      );
      return;
    }
    Dialog.alert(
      mode === "sync" ? gt`Prompts synced` : gt`Prompts copied`,
      gt`Saved on ${{ destinations: saved.map(({ label }) => label).join(", ") }}.`,
    );
    setOpen(false);
  };

  const requestTransfer = (): void => {
    if (pending || !canWrite || !source || writes.length === 0) return;
    if (mode !== "sync") {
      void transfer();
      return;
    }
    Dialog.alert(
      gt`Sync prompts?`,
      gt`Make prompts on ${{ destinations: writes.map(({ label }) => label).join(", ") }} exactly match ${{ source: source.label }}? This replaces matching prompts and deletes ${{ removed: writes.reduce((count, target) => count + target.removed.length, 0) }} destination-only prompts. The source is not changed.`,
      [
        { text: gt`Cancel` },
        { text: gt`Sync prompts`, style: "destructive", onPress: () => void transfer() },
      ],
    );
  };

  return (
    <SettingsSection title={gt`Share prompts`}>
      <ListActionRow
        label={gt`Copy or sync`}
        disabled={pending || selectedTargets.length === 0}
        onPress={() => {
          setMode("copy");
          setSourceId(
            sources.find(
              (entry) => Object.keys(entry.serverConfig.settings.savedPrompts).length > 0,
            )?.environmentId ??
              sources[0]?.environmentId ??
              null,
          );
          setOpen(!open);
        }}
      />
      {open ? (
        <>
          <View className="gap-2 px-4 py-3">
            <Text className="text-sm text-foreground-muted">
              {gt`Changes run once, not automatically. Variables are copied as written. The source is not changed.`}
            </Text>
            <Text className="text-sm text-foreground-muted">
              {gt`Destinations: ${{ environments: destinations.map(({ label, displayUrl }) => (displayUrl ? `${label} · ${displayUrl}` : label)).join(", ") }}.`}
            </Text>
            <Text className="font-t3-medium">{gt`Source environment`}</Text>
            {sources.length === 0 ? (
              <Text className="text-sm text-foreground-muted">
                {gt`Connect another environment to copy or sync its prompts here.`}
              </Text>
            ) : null}
          </View>
          {sources.map((entry) => (
            <SelectionRow
              key={entry.environmentId}
              title={entry.label}
              subtitle={entry.displayUrl ?? undefined}
              selected={entry.environmentId === source?.environmentId}
              disabled={pending}
              onPress={() => setSourceId(entry.environmentId)}
            />
          ))}
          {SAVED_PROMPT_TRANSFER_MODES.map((option) => (
            <ListChoiceRow
              key={option.value}
              label={option.label}
              description={option.description}
              selected={mode === option.value}
              disabled={pending}
              onPress={() => setMode(option.value)}
            />
          ))}
          {writes.map((target) => (
            <View key={target.environmentId} className="gap-1 px-4 py-3">
              <Text className="text-xs text-foreground-muted">
                {gt`${{ environment: target.label }}: ${{ added: target.added }} added, ${{ replaced: target.updated }} replaced, ${{ removed: target.removed.length }} removed.`}
              </Text>
              {target.removed.length > 0 ? (
                <Text className="text-xs text-danger-foreground">
                  {gt`Remove: ${{ names: target.removed.map((name) => `>${name}`).join(", ") }}`}
                </Text>
              ) : null}
            </View>
          ))}
          <ListActionRow
            label={mode === "sync" ? gt`Sync prompts` : gt`Copy prompts`}
            tone={mode === "sync" ? "danger" : "default"}
            loading={pending}
            disabled={!canWrite || writes.length === 0}
            description={
              !canWrite
                ? gt`You need settings permission on each destination.`
                : writes.length === 0
                  ? gt`No changes with these options.`
                  : undefined
            }
            onPress={requestTransfer}
          />
        </>
      ) : null}
    </SettingsSection>
  );
}
