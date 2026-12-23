// oxlint-disable effecttsgo/node-builtin-import -- Read colocated Git and Jujutsu workspace metadata.
import * as NodePath from "node:path";

import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";

import { GitCommandError } from "@t3tools/contracts/git";
import {
  type VcsError,
  VcsRepositoryDetectionError,
  VcsUnsupportedOperationError,
} from "@t3tools/contracts/vcs";

export const jjOnlyWorkspaceMessage =
  "This Jujutsu workspace has no Git checkout. Use jj directly, or open a separate Git checkout.";

const jjCheckpointUnsupportedMessage = "T3 Code does not manage checkpoints in Jujutsu workspaces.";

type VcsMarker = "jj-only" | "colocated" | "git";

export interface JjRepoPaths {
  /** Workspace root for `cwd`, the directory holding the `.jj` this cwd belongs to. */
  readonly workspaceRoot: string;
  /** Root of the `default` workspace, the only one that can hold `.git`. */
  readonly mainWorkspaceRoot: string;
  /** `<mainWorkspaceRoot>/.git` when the repo is colocated; `null` otherwise. */
  readonly gitDir: string | null;
  /** True when `<workspaceRoot>/.jj/repo` is a file (a secondary workspace). */
  readonly isSecondaryWorkspace: boolean;
}

const isDirectory = (fileSystem: FileSystem.FileSystem, candidate: string) =>
  fileSystem.stat(candidate).pipe(
    Effect.map((info) => info.type === "Directory"),
    Effect.orElseSucceed(() => false),
  );

const exists = (fileSystem: FileSystem.FileSystem, candidate: string) =>
  fileSystem.exists(candidate).pipe(Effect.orElseSucceed(() => false));

// The nearest marker owns cwd, including Git worktrees nested inside a Jujutsu repository.
// Missing directories must not resolve to an unrelated repository above them.
const findVcsMarker = Effect.fn("JjRepo.findVcsMarker")(function* (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  cwd: string,
): Effect.fn.Return<VcsMarker | null, never> {
  if (!(yield* isDirectory(fileSystem, cwd))) {
    return null;
  }

  let current = yield* fileSystem.realPath(cwd).pipe(Effect.orElseSucceed(() => cwd));

  for (;;) {
    const hasGit = yield* exists(fileSystem, path.join(current, ".git"));
    if (yield* isDirectory(fileSystem, path.join(current, ".jj"))) {
      return hasGit ? "colocated" : "jj-only";
    }
    if (hasGit) return "git";

    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
});

export const isLegacyJjWorkspace = (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  cwd: string,
) =>
  findVcsMarker(fileSystem, path, cwd).pipe(
    Effect.map((marker) => marker === "jj-only" || marker === "colocated"),
  );

export const isJjOnlyWorkspace = (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  cwd: string,
) => findVcsMarker(fileSystem, path, cwd).pipe(Effect.map((marker) => marker === "jj-only"));

export const requireNotJjOnlyWorkspace = Effect.fn("JjRepo.requireNotJjOnlyWorkspace")(function* (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  operation: string,
  cwd: string,
) {
  if (yield* isJjOnlyWorkspace(fileSystem, path, cwd)) {
    return yield* new GitCommandError({
      operation,
      command: "git",
      cwd,
      detail: jjOnlyWorkspaceMessage,
    });
  }
});

export const requireNonJjCheckpointWorkspace = Effect.fn("JjRepo.requireNonJjCheckpointWorkspace")(
  function* (fileSystem: FileSystem.FileSystem, path: Path.Path, operation: string, cwd: string) {
    if (yield* isLegacyJjWorkspace(fileSystem, path, cwd)) {
      return yield* new VcsUnsupportedOperationError({
        operation,
        kind: "jj",
        detail: jjCheckpointUnsupportedMessage,
      });
    }
  },
);

/**
 * PURE. `<workspaceRoot>/.jj/repo` in a secondary workspace is a pointer to the main repo's
 * `.jj/repo`, usually relative, and relative to `<workspaceRoot>/.jj`, not to the workspace root.
 */
function mainWorkspaceRootFromRepoPointer(
  workspaceRoot: string,
  repoPointerContents: string,
): string {
  const pointer = repoPointerContents.trim();
  const resolved = NodePath.isAbsolute(pointer)
    ? pointer
    : NodePath.resolve(NodePath.join(workspaceRoot, ".jj"), pointer);
  return NodePath.dirname(NodePath.dirname(resolved));
}

export const resolveJjRepoPaths = Effect.fn("JjRepo.resolveJjRepoPaths")(function* (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  workspaceRoot: string,
): Effect.fn.Return<JjRepoPaths, VcsError> {
  const resolvedWorkspaceRoot = yield* fileSystem
    .realPath(workspaceRoot)
    .pipe(Effect.orElseSucceed(() => workspaceRoot));
  const repoPointer = path.join(resolvedWorkspaceRoot, ".jj", "repo");
  const isMainWorkspace = yield* isDirectory(fileSystem, repoPointer);

  let mainWorkspaceRoot = resolvedWorkspaceRoot;
  if (!isMainWorkspace) {
    const pointerContents = yield* fileSystem.readFileString(repoPointer).pipe(
      Effect.mapError(
        (cause) =>
          new VcsRepositoryDetectionError({
            operation: "JjRepo.resolveJjRepoPaths",
            cwd: workspaceRoot,
            detail: "Could not read the Jujutsu workspace repository pointer.",
            cause,
          }),
      ),
    );
    const pointedRoot = mainWorkspaceRootFromRepoPointer(resolvedWorkspaceRoot, pointerContents);
    mainWorkspaceRoot = yield* fileSystem
      .realPath(pointedRoot)
      .pipe(Effect.orElseSucceed(() => pointedRoot));
  }

  const gitDirCandidate = path.join(mainWorkspaceRoot, ".git");
  const colocated = yield* isDirectory(fileSystem, gitDirCandidate);

  return {
    workspaceRoot: resolvedWorkspaceRoot,
    mainWorkspaceRoot,
    gitDir: colocated ? gitDirCandidate : null,
    isSecondaryWorkspace: !isMainWorkspace,
  } satisfies JjRepoPaths;
});
