import { useGT } from "gt-react";

import { SettingResetButton, SettingsRow } from "../components/settings/settingsLayout";
import { useSearchableSetting } from "../components/settings/settingsSearch";
import {
  useScopedSettings,
  useUpdateScopedSettings,
} from "../components/settings/useScopedSettings";
import { Switch } from "../components/ui/switch";

export function CopyOnSelectSetting() {
  const gt = useGT();
  const setting = useSearchableSetting();
  const enabled = useScopedSettings((settings) => settings.copyOnSelect);
  const updateSettings = useUpdateScopedSettings();
  return (
    <SettingsRow
      {...setting("copy-on-select")}
      resetAction={
        !enabled ? (
          <SettingResetButton
            ariaLabel={gt`Reset to default`}
            onClick={() => updateSettings({ copyOnSelect: true })}
          />
        ) : null
      }
      control={
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => updateSettings({ copyOnSelect: checked })}
          aria-label={gt`Copy highlighted text to clipboard`}
        />
      }
    />
  );
}
