import { requireNativeModule } from "expo";
import { Platform } from "react-native";

import { downloadAndShareAttachment } from "../lib/attachmentDownload";

export async function saveWorkspaceFile(input: {
  readonly url: string;
  readonly name: string;
  readonly mimeType: string | null;
  readonly signal: AbortSignal;
  readonly sourceIdentifier?: string;
}): Promise<void> {
  if (input.signal.aborted) return;
  if (Platform.OS === "android" && Platform.Version >= 29) {
    const downloads = requireNativeModule<{
      downloadToDownloads(url: string, name: string, mimeType: string | null): Promise<void>;
    }>("T3NativeControls");
    await downloads.downloadToDownloads(input.url, input.name, input.mimeType);
    return;
  }

  await downloadAndShareAttachment({
    url: input.url,
    attachment: { name: input.name, mimeType: input.mimeType ?? "application/octet-stream" },
    signal: input.signal,
    sourceIdentifier: input.sourceIdentifier,
  });
}
