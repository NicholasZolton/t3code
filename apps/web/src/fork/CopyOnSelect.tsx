import { useEffect } from "react";

import { writeTextToClipboard } from "../hooks/useCopyToClipboard";
import { getClientSettings, useClientSettings } from "../hooks/useSettings";
import { useOwnerWindow } from "../lib/ownerWindow";

function selectedText(doc: Document) {
  const field = doc.activeElement;
  if (field?.localName === "input" || field?.localName === "textarea") {
    const input = field as HTMLInputElement | HTMLTextAreaElement;
    if (
      input.matches('[type="password"], [data-private-selection], .t3-ghostty-input') ||
      input.selectionStart === null ||
      input.selectionEnd === null
    ) {
      return "";
    }
    return input.value.slice(input.selectionStart, input.selectionEnd);
  }
  return doc.getSelection()?.toString() ?? "";
}

export function CopyOnSelect() {
  const view = useOwnerWindow();
  const enabled = useClientSettings((settings) => settings.copyOnSelect);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Listen for selection gestures in this window while automatic copying is enabled.
  useEffect(() => {
    if (!enabled) return;
    const doc = view.document;
    let before: string | undefined;
    const copy = (text: string) => {
      if (!text) return;
      if (view.navigator.clipboard?.writeText) {
        void view.navigator.clipboard.writeText(text).catch(() => {});
      } else {
        doc.execCommand("copy");
      }
    };
    const down = (event: PointerEvent) => {
      before = event.button === 0 ? selectedText(doc) : undefined;
    };
    const start = () => {
      if (before !== undefined) before = "";
    };
    const up = (event: PointerEvent) => {
      const previous = before;
      before = undefined;
      if (previous === undefined || event.button !== 0) return;
      const text = selectedText(doc);
      if (text !== previous) copy(text);
    };
    const key = (event: KeyboardEvent) => {
      if (
        (event.shiftKey &&
          /^(Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown)$/.test(event.key)) ||
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a")
      ) {
        copy(selectedText(doc));
      }
    };
    doc.addEventListener("pointerdown", down, true);
    doc.addEventListener("selectstart", start, true);
    doc.addEventListener("pointerup", up, true);
    doc.addEventListener("keyup", key, true);
    return () => {
      doc.removeEventListener("pointerdown", down, true);
      doc.removeEventListener("selectstart", start, true);
      doc.removeEventListener("pointerup", up, true);
      doc.removeEventListener("keyup", key, true);
    };
  }, [enabled, view]);
  return null;
}

export function copyTerminalSelection(terminal: { getSelection(): string }) {
  if (!getClientSettings().copyOnSelect) return;
  const text = terminal.getSelection();
  if (text) void writeTextToClipboard(text).catch(() => {});
}
