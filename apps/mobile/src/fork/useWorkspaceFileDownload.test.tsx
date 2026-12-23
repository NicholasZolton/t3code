import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

import type { downloadAndShareAttachment } from "../lib/attachmentDownload";
import type { refreshAssetUrl } from "../state/assets";
import {
  useWorkspaceFileDownload,
  type WorkspaceFileDownloadAction,
  type WorkspaceFileDownloadTarget,
} from "./useWorkspaceFileDownload";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn<typeof refreshAssetUrl>(),
  share: vi.fn<typeof downloadAndShareAttachment>(),
  downloadToDownloads:
    vi.fn<(url: string, name: string, mimeType: string | null) => Promise<void>>(),
  platform: {
    OS: process.env.T3_MOBILE_TEST_PLATFORM === "android" ? "android" : "ios",
    Version: 37,
  },
  alert: vi.fn(),
}));

vi.mock("expo", () => ({
  requireNativeModule: () => ({ downloadToDownloads: mocks.downloadToDownloads }),
}));
vi.mock("react-native", () => ({ Platform: mocks.platform }));
vi.mock("../state/assets", () => ({ refreshAssetUrl: mocks.refresh }));
vi.mock("../lib/attachmentDownload", () => ({ downloadAndShareAttachment: mocks.share }));
vi.mock("../components/ui/Dialog", () => ({ alert: mocks.alert }));

const environmentId = EnvironmentId.make("remote");
const signedUrl = "https://remote.example/api/assets/signed/file";

function renderDownload(target: WorkspaceFileDownloadTarget): {
  readonly action: WorkspaceFileDownloadAction;
  readonly [Symbol.dispose]: () => void;
} {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mocks.refresh.mockReset().mockResolvedValue(signedUrl);
  mocks.share.mockReset().mockResolvedValue(undefined);
  mocks.downloadToDownloads.mockReset().mockResolvedValue(undefined);
  mocks.alert.mockReset();
  const root = createRoot(document.createElement("div"));
  let action: WorkspaceFileDownloadAction | null = null;
  function Probe(): null {
    action = useWorkspaceFileDownload(target);
    return null;
  }
  act(() => root.render(<Probe />));
  return {
    get action() {
      if (action === null) throw new Error("Expected an available download action");
      return action;
    },
    [Symbol.dispose]: () => act(() => root.unmount()),
  };
}

it("exports a non-previewable workspace file from a fresh attachment URL", async () => {
  using screen = renderDownload({ environmentId, cwd: "/repo/output" });

  await act(async () => {
    await screen.action.run("build/raw data.7z");
  });

  expect(mocks.refresh).toHaveBeenCalledWith(
    environmentId,
    {
      _tag: "draft-workspace-file",
      cwd: "/repo/output",
      path: "build/raw data.7z",
      disposition: "attachment",
    },
    expect.any(AbortSignal),
  );
  if (mocks.platform.OS === "android") {
    expect(mocks.downloadToDownloads).toHaveBeenCalledWith(signedUrl, "raw data.7z", null);
    expect(mocks.share).not.toHaveBeenCalled();
    return;
  }
  expect(mocks.share).toHaveBeenCalledWith(
    expect.objectContaining({
      url: signedUrl,
      attachment: { name: "raw data.7z", mimeType: "application/octet-stream" },
    }),
  );
});

it("does not hand off a thread file after the viewer is closed", async () => {
  const threadId = ThreadId.make("thread-1");
  const screen = renderDownload({ environmentId, threadId });
  const pending = Promise.withResolvers<string | null>();
  mocks.refresh.mockReturnValue(pending.promise);
  let task: Promise<void> | undefined;
  act(() => {
    task = screen.action.run("/tmp/archive.zip");
  });
  screen[Symbol.dispose]();
  pending.resolve(signedUrl);
  await task;

  expect(mocks.refresh).toHaveBeenCalledWith(
    environmentId,
    { _tag: "media-file", threadId, path: "/tmp/archive.zip", disposition: "attachment" },
    expect.objectContaining({ aborted: true }),
  );
  expect(mocks.share).not.toHaveBeenCalled();
  expect(mocks.downloadToDownloads).not.toHaveBeenCalled();
  expect(mocks.alert).not.toHaveBeenCalled();
});
