import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import * as ServerConfig from "../config.ts";
import * as VcsProcess from "../vcs/VcsProcess.ts";
import * as GitManager from "./GitManager.ts";
import * as GitWorkflowService from "./GitWorkflowService.ts";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import * as VcsDriverRegistry from "../vcs/VcsDriverRegistry.ts";
import * as VcsProjectConfig from "../vcs/VcsProjectConfig.ts";

it.layer(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))("GitWorkflowService", (it) => {
  it.effect("names core.worktree when a redirected work tree blocks a command", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "t3-git-redirect-" });
      const cwd = `${root}/project`;
      const other = `${root}/other`;
      yield* fs.makeDirectory(cwd);
      yield* fs.makeDirectory(other);
      const git = yield* GitVcsDriver.GitVcsDriver;
      for (const args of [["init"], ["config", "--local", "core.worktree", other]]) {
        yield* git.execute({ operation: "test.setupRepo", cwd, args });
      }
      const workflow = yield* GitWorkflowService.GitWorkflowService;
      assert.isFalse((yield* workflow.listRefs({ cwd })).isRepo);
      const commitError = yield* workflow.hasCommit({ cwd, refName: "HEAD" }).pipe(Effect.flip);
      assert.include(commitError.message, "core.worktree");
    }).pipe(
      Effect.scoped,
      Effect.provide(
        GitWorkflowService.layer.pipe(
          Layer.provide(Layer.mock(GitManager.GitManager)({})),
          Layer.provide(
            Layer.effect(VcsDriverRegistry.VcsDriverRegistry, VcsDriverRegistry.make).pipe(
              Layer.provide(
                Layer.mock(VcsProjectConfig.VcsProjectConfig)({
                  resolveKind: (input) => Effect.succeed(input.requestedKind ?? "auto"),
                }),
              ),
            ),
          ),
          Layer.provideMerge(GitVcsDriver.layer),
          Layer.provideMerge(VcsProcess.layer),
          Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "t3-git-redirect-" })),
          Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
        ),
      ),
    ),
  );

  it.effect("finds a name among the refs of every namespace", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const cwd = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-ref-named-" });
      const workflow = yield* GitWorkflowService.GitWorkflowService;
      const driver = yield* GitVcsDriver.GitVcsDriver;
      for (const args of [
        ["init", "-b", "main"],
        ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "--allow-empty", "-m", "init"],
        ["update-ref", "refs/remotes/upstream/feature/topic", "HEAD"],
        ["symbolic-ref", "refs/remotes/origin/alias", "refs/heads/main"],
        ["update-ref", "refs/mirror/origin/mirrored", "HEAD"],
      ]) {
        yield* driver.execute({ operation: "test.setupRepo", cwd, args });
      }
      const found = yield* Effect.forEach(
        ["main", "feature/topic", "alias", "mirrored", "t3/renamed", "feature/*"],
        (refName) => workflow.hasRefNamed({ cwd, refName }),
      );
      assert.deepEqual(found, [true, true, true, true, false, false]);
    }).pipe(
      Effect.scoped,
      Effect.provide(
        GitWorkflowService.layer.pipe(
          Layer.provide(
            Layer.mock(VcsDriverRegistry.VcsDriverRegistry)({
              resolve: () => Effect.succeed({ kind: "git" } as VcsDriverRegistry.VcsDriverHandle),
            }),
          ),
          Layer.provide(Layer.mock(GitManager.GitManager)({})),
          Layer.provideMerge(GitVcsDriver.layer),
          Layer.provideMerge(VcsProcess.layer),
          Layer.provideMerge(
            ServerConfig.layerTest(process.cwd(), { prefix: "t3-ref-named-" }).pipe(
              Layer.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
            ),
          ),
          Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
        ),
      ),
    ),
  );

  it.effect("removes a worktree of a project the registry cannot resolve, such as a bare one", () =>
    Effect.gen(function* () {
      const workflow = yield* GitWorkflowService.GitWorkflowService;
      yield* workflow.removeWorktree({ cwd: "/repo.git", path: "/wt/feature", force: true });
    }).pipe(
      Effect.provide(
        GitWorkflowService.layer.pipe(
          Layer.provide(
            Layer.mock(VcsDriverRegistry.VcsDriverRegistry)({
              resolve: () => Effect.die("a bare repository has no work tree to resolve"),
            }),
          ),
          Layer.provide(Layer.mock(GitManager.GitManager)({})),
          Layer.provide(
            Layer.mock(GitVcsDriver.GitVcsDriver)({
              removeWorktree: () => Effect.void,
            }),
          ),
        ),
      ),
    ),
  );

  it.effect("reads no HEAD path from a removed worktree without spawning Git", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const parent = yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-removed-wt-" });
      const removed = `${parent}/removed`;
      const workflow = yield* GitWorkflowService.GitWorkflowService;
      assert.strictEqual(yield* workflow.headPath(removed), null);
    }).pipe(
      Effect.scoped,
      Effect.provide(
        GitWorkflowService.layer.pipe(
          Layer.provide(Layer.mock(VcsDriverRegistry.VcsDriverRegistry)({})),
          Layer.provide(Layer.mock(GitManager.GitManager)({})),
          Layer.provide(
            Layer.mock(GitVcsDriver.GitVcsDriver)({
              execute: (input) => Effect.die(`spawned Git in ${input.cwd}`),
            }),
          ),
        ),
      ),
    ),
  );

  it.effect("creates and removes Git worktrees from a colocated Jujutsu project", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const parent = yield* fs.makeTempDirectoryScoped({ prefix: "t3-remove-colocated-" });
      const cwd = path.join(parent, "repo");
      const target = path.join(parent, "worktree");
      const remotePath = path.join(parent, "remote.git");
      yield* fs.makeDirectory(cwd);
      const git = yield* GitVcsDriver.GitVcsDriver;
      for (const args of [
        ["init", "-b", "main"],
        ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "--allow-empty", "-m", "init"],
        ["init", "--bare", remotePath],
        ["remote", "add", "origin", remotePath],
        ["push", "origin", "main"],
      ]) {
        yield* git.execute({ operation: "test.setupRepo", cwd, args });
      }
      yield* fs.makeDirectory(path.join(cwd, ".jj"));
      yield* fs.makeDirectory(path.join(cwd, ".t3code"));
      yield* fs.writeFileString(path.join(cwd, ".t3code", "vcs.json"), '{"vcs":{"kind":"jj"}}');

      const workflow = yield* GitWorkflowService.GitWorkflowService;
      const refName = "main";
      const remote = yield* workflow.resolveWorktreeBaseRemote({ cwd, refName });
      assert.deepEqual(remote, { remoteName: "origin", branchName: refName });
      if (remote === null) return assert.fail("expected an origin base");
      const base = yield* workflow.fetchWorktreeBaseCommit({ cwd, refName, remote });
      if (base === null) return assert.fail("expected a fetched base commit");
      yield* workflow.createWorktree({
        cwd,
        path: target,
        refName: base.commitSha,
        newRefName: "feature",
      });
      const checkedOut = yield* git.execute({
        operation: "test.readWorktreeHead",
        cwd: target,
        args: ["rev-parse", "HEAD"],
      });
      assert.equal(checkedOut.stdout.trim(), base.commitSha);
      assert.isTrue(yield* fs.exists(path.join(target, ".git")));
      assert.isFalse(yield* fs.exists(path.join(target, ".jj")));

      yield* fs.makeDirectory(path.join(target, ".jj"));
      yield* fs.writeFileString(path.join(target, ".jj", "state"), "legacy workspace");
      yield* workflow.removeWorktree({ cwd, path: target, force: true });
      assert.isFalse(yield* fs.exists(target));
      assert.isTrue(yield* fs.exists(path.join(cwd, ".jj")));
      const listing = yield* git.execute({
        operation: "test.listWorktrees",
        cwd,
        args: ["worktree", "list", "--porcelain"],
      });
      assert.notInclude(listing.stdout, target);
    }).pipe(
      Effect.scoped,
      Effect.provide(
        GitWorkflowService.layer.pipe(
          Layer.provide(VcsDriverRegistry.layer),
          Layer.provide(
            Layer.unwrap(
              Effect.map(GitVcsDriver.GitVcsDriver, (driver) =>
                Layer.mock(GitManager.GitManager)({ createWorktree: driver.createWorktree }),
              ),
            ),
          ),
          Layer.provideMerge(GitVcsDriver.layer),
          Layer.provideMerge(VcsProcess.layer),
          Layer.provideMerge(
            ServerConfig.layerTest(process.cwd(), { prefix: "t3-remove-colocated-" }).pipe(
              Layer.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
            ),
          ),
          Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
        ),
      ),
    ),
  );
});
