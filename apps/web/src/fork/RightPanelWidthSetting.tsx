import { useGT } from "gt-react";
import { SettingResetButton, SettingsRow } from "../components/settings/settingsLayout";
import { useSearchableSetting } from "../components/settings/settingsSearch";
import {
  useScopedSettings,
  useUpdateScopedSettings,
} from "../components/settings/useScopedSettings";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";

export function RightPanelWidthSetting() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const width = useScopedSettings((settings) => settings.rightPanelWidth);
  const update = useUpdateScopedSettings();
  const remembered = gt`Remember last width`;
  return (
    <SettingsRow
      {...searchableSetting("right-panel-width")}
      description={gt`Choose how much of the window the right panel takes when it opens.`}
      resetAction={
        width !== 0 ? (
          <SettingResetButton
            ariaLabel={gt`Reset to default`}
            onClick={() => update({ rightPanelWidth: 0 })}
          />
        ) : null
      }
      control={
        <div className="w-full sm:w-44">
          <Select
            value={width}
            onValueChange={(value) => {
              if (value !== null) update({ rightPanelWidth: value });
            }}
          >
            <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Right panel width`}>
              <SelectValue>{width ? `${width}%` : remembered}</SelectValue>
            </SelectTrigger>
            <SelectPopup align="end" alignItemWithTrigger={false}>
              <SelectItem value={0}>{remembered}</SelectItem>
              {([33, 50, 67] as const).map((percent) => (
                <SelectItem key={percent} value={percent}>
                  {percent}%
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>
      }
    />
  );
}
