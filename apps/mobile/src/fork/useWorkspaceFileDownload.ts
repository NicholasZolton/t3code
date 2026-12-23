import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import type { AssetResource } from "@t3tools/contracts/assets";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { hostPreviewMimeTypeFromExtension } from "@t3tools/shared/filePreview";
import { fileBasename } from "@t3tools/shared/path";
import { useGT, useMessages } from "gt-react-native";
import { useEffect, useRef, useState } from "react";

import * as Dialog from "../components/ui/Dialog";
import { refreshAssetUrl } from "../state/assets";
import { saveWorkspaceFile } from "./saveWorkspaceFile";

export type WorkspaceFileDownloadTarget = {
  readonly environmentId: EnvironmentId;
} & ({ readonly cwd: string } | { readonly threadId: ThreadId });

export const WORKSPACE_FILE_DOWNLOAD_ID = "download";

export type WorkspaceFileDownloadAction = {
  readonly id: typeof WORKSPACE_FILE_DOWNLOAD_ID;
  readonly title: string;
  readonly icon: "tray.and.arrow.down";
  readonly disabled: boolean;
  readonly run: (
    path: string | ((signal: AbortSignal) => Promise<string>),
  ) => Promise<void> | undefined;
};

export function useWorkspaceFileDownload(
  target: WorkspaceFileDownloadTarget | null,
  sourceIdentifier?: string,
): WorkspaceFileDownloadAction | null {
  const gt = useGT();
  const messages = useMessages();
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cancels the pending export when its caller unmounts
  useEffect(() => () => active.current?.abort(), []);

  if (target === null) return null;
  return {
    id: WORKSPACE_FILE_DOWNLOAD_ID,
    title: busy ? gt`Downloading…` : gt({ context: "verb" })`Download`,
    icon: "tray.and.arrow.down",
    disabled: busy,
    run: (resolvePath) => {
      if (active.current !== null) return;
      const request = new AbortController();
      const { signal } = request;
      active.current = request;
      setBusy(true);
      return (async () => {
        const path = typeof resolvePath === "string" ? resolvePath : await resolvePath(signal);
        if (signal.aborted) return;
        const resource: AssetResource =
          "cwd" in target
            ? { _tag: "draft-workspace-file", cwd: target.cwd, path, disposition: "attachment" }
            : { _tag: "media-file", threadId: target.threadId, path, disposition: "attachment" };
        const url = await refreshAssetUrl(target.environmentId, resource, signal);
        if (signal.aborted) return;
        if (url === null)
          throw new Error(gt`The file could not be loaded. Reconnect and try again.`);
        const name = fileBasename(path);
        const dot = name.lastIndexOf(".");
        const mimeType = dot < 0 ? null : hostPreviewMimeTypeFromExtension(name.slice(dot));
        await saveWorkspaceFile({ url, name, mimeType, signal, sourceIdentifier });
      })()
        .catch((cause: unknown) => {
          if (signal.aborted) return;
          Dialog.alert(
            gt`Could not download file`,
            errorDisplayMessage(cause, messages) ?? gt`Try again.`,
          );
        })
        .finally(() => {
          active.current = null;
          if (!signal.aborted) setBusy(false);
        });
    },
  };
}
