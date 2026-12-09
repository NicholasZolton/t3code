import { useSyncExternalStore } from "react";
import { useClientSettings } from "../hooks/useSettings";

function subscribeToResize(notify: () => void) {
  window.addEventListener("resize", notify);
  return () => window.removeEventListener("resize", notify);
}

const skipResize = () => () => {};
const viewportWidth = () => window.innerWidth;
const fallbackWidth = () => 1280;

export function useRightPanelWidth(storageKey: string, defaultWidth: number) {
  const percent = useClientSettings((settings) => settings.rightPanelWidth);
  const viewport = useSyncExternalStore(
    percent ? subscribeToResize : skipResize,
    percent ? viewportWidth : fallbackWidth,
    fallbackWidth,
  );
  return percent
    ? {
        storageKey: `${storageKey}:${percent}`,
        defaultWidth: Math.round((viewport * percent) / 100),
        persist: false,
      }
    : { storageKey, defaultWidth };
}
