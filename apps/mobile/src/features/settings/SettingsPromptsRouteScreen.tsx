import { T, useGT } from "gt-react-native";
import { useState } from "react";
import {
  SAVED_PROMPT_BODY_MAX_LENGTH,
  SAVED_PROMPT_NAME_MAX_LENGTH,
  SAVED_PROMPT_NAME_PATTERN,
} from "@t3tools/contracts/settings";
import { Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "../../components/ui/AppText";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import * as Dialog from "../../components/ui/Dialog";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { SettingsSection } from "./components/SettingsSection";
import { SettingsScreen } from "./components/SettingsScreen";
import { useSettingsEnvironmentMenu } from "./components/SettingsEnvironmentFilterHeader";
import { useSettingsEnvironmentFilter } from "./settings-environment-filter";
import { SharePromptsSection } from "./SharePromptsSection";

export function SettingsPromptsRouteScreen() {
  const gt = useGT();
  const environmentMenu = useSettingsEnvironmentMenu();
  const insets = useSafeAreaInsets();
  const { selectedTargets, selectedProjectKey } = useSettingsEnvironmentFilter();
  const update = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const prompts: Record<string, string> = Object.assign(
    {},
    ...selectedTargets.map((entry) => entry.serverConfig.settings.savedPrompts).reverse(),
  );
  const trimmedName = name.trim();
  const canSave =
    SAVED_PROMPT_NAME_PATTERN.test(trimmedName) &&
    trimmedName.length <= SAVED_PROMPT_NAME_MAX_LENGTH &&
    body.trim().length > 0 &&
    body.length <= SAVED_PROMPT_BODY_MAX_LENGTH &&
    (editing === trimmedName || !Object.hasOwn(prompts, trimmedName));

  const open = (promptName: string | null) => {
    setName(promptName ?? "");
    setBody(promptName === null ? "" : (prompts[promptName] ?? ""));
    setEditing(promptName ?? "");
  };
  const write = async (patch: Record<string, string | null>): Promise<void> => {
    setPending(true);
    try {
      const results = await Promise.all(
        selectedTargets.map((target) =>
          update({
            environmentId: target.environmentId,
            input: { patch: { savedPrompts: patch } },
          }),
        ),
      );
      if (results.some((result) => result._tag !== "Success")) {
        Dialog.alert(gt`Prompt not saved`, gt`One or more machines could not save the prompt.`);
      } else {
        setEditing(null);
      }
    } catch (error) {
      Dialog.alert(gt`Prompt not saved`, error instanceof Error ? error.message : gt`Try again.`);
    }
    setPending(false);
  };

  return (
    <SettingsScreen title={gt`Prompts`} menus={[environmentMenu]}>
      <ScreenScrollView
        contentContainerClassName="gap-5 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 18) + 18 }}
      >
        <Text className="text-sm text-foreground-muted">
          <T>
            Type &gt; followed by a short name in the composer. {"{{env.NAME}}"} reads from the host
            machine; {"{{clipboard}}"} reads this device’s clipboard.
          </T>
        </Text>
        {selectedProjectKey !== null ? (
          <Text className="text-sm text-foreground-muted">
            <T>Select environments instead of a project to edit prompts.</T>
          </Text>
        ) : null}
        {selectedTargets.length > 1 ? (
          <Text className="text-xs text-foreground-muted">
            <T>Changes are saved to every selected machine.</T>
          </Text>
        ) : null}
        {selectedProjectKey === null ? (
          <SettingsSection title={gt`Reusable prompts`}>
            {Object.entries(prompts)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([promptName, promptBody]) => (
                <View key={promptName} className="gap-1 border-b border-border p-4">
                  <Text className="font-t3-medium">{`>${promptName}`}</Text>
                  <Text numberOfLines={2} className="text-xs text-foreground-muted">
                    {promptBody}
                  </Text>
                  <View className="flex-row gap-5 pt-2">
                    <Pressable
                      disabled={pending}
                      onPress={() => open(promptName)}
                      accessibilityRole="button"
                    >
                      <Text className="text-primary">
                        <T>Edit</T>
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={pending}
                      onPress={() =>
                        Dialog.alert(gt`Delete prompt?`, gt`Remove >${{ promptName }}?`, [
                          { text: gt`Cancel` },
                          {
                            text: gt`Delete`,
                            style: "destructive",
                            onPress: () => void write({ [promptName]: null }),
                          },
                        ])
                      }
                      accessibilityRole="button"
                    >
                      <Text className="text-danger-foreground">
                        <T>Delete</T>
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            <Pressable className="p-4" accessibilityRole="button" onPress={() => open(null)}>
              <Text className="text-primary">
                <T>Add prompt</T>
              </Text>
            </Pressable>
          </SettingsSection>
        ) : null}
        {selectedProjectKey === null ? <SharePromptsSection /> : null}
        {editing !== null && selectedProjectKey === null ? (
          <View className="gap-3 rounded-2xl border border-border p-4">
            <Text className="font-t3-medium">
              <T>Short name</T>
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              maxLength={SAVED_PROMPT_NAME_MAX_LENGTH}
              placeholder={gt`pr`}
              autoCapitalize="none"
              autoCorrect={false}
              className="rounded-lg border border-border p-3 text-foreground"
            />
            <Text className="font-t3-medium">
              <T>Prompt</T>
            </Text>
            <TextInput
              value={body}
              onChangeText={setBody}
              maxLength={SAVED_PROMPT_BODY_MAX_LENGTH}
              placeholder={gt`Go ahead and file a PR…`}
              multiline
              className="min-h-32 rounded-lg border border-border p-3 text-foreground"
              textAlignVertical="top"
            />
            <View className="flex-row gap-5">
              <Pressable
                disabled={!canSave || pending}
                accessibilityRole="button"
                onPress={() =>
                  void write({
                    ...(editing && editing !== trimmedName ? { [editing]: null } : {}),
                    [trimmedName]: body,
                  })
                }
              >
                <Text className="text-primary">
                  <T>Save</T>
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setEditing(null)}>
                <Text>
                  <T>Cancel</T>
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScreenScrollView>
    </SettingsScreen>
  );
}
