# T3 Code

T3 Code is a minimal GUI for coding agents. A Node WebSocket server connects web, desktop, and mobile clients to provider CLIs and SDKs.

You can think of T3 Code as an open source "bring-your-own-subscription" alternative to apps like Claude Desktop, Codex App, Cursor Glass and Conductor.

## What makes T3 Code special?

We have over 500,000 users who love T3 Code. It's important we maintain the things they love as we continue to iterate on the product. Here's a brief list of the things we can never compromise on.

### 1. Open at the core

T3 Code is truly open. We share our roadmap, we share how we think about things, and of course we share all our code. A large number of our users run forks (our MIT license covers source code only, not T3 Code's trademarks or branding; see [TRADEMARK.md](TRADEMARK.md)). We work in the open, and should strive to stay that way.

### 2. Performance without compromise

Lots of apps have gotten bogged down with bad tech decisions and "slop". We have not, and we're proud of the performance of T3 Code. We regularly audit for performance regressions, often caused by sending too much data over websockets, css animations causing gpu spikes, lists being hard to render, and more. Make sure all changes are considerate of performance impact.

### 3. Remote ready

The architecture of T3 Code's websocket layer (`t3`) enables a lot of awesome remote features. These have become core to the product. Whether users are connecting directly over their local network, using Tailscale, or leaning in fully with T3 Connect (our tunnel solution, also in this repo), we need to make sure new features are properly supported.

### 4. Multi-surface

T3 Code has 3 key app surfaces: **web**, **desktop**, and **mobile**.

**Web** is kind of two surfaces, as we have the public facing "app.t3.codes" as well as locally hosting the web app through the `t3` command. Both need to be supported by all new features where reasonable.

**Desktop** is the main surface most users install first. It's a full Electron app that bundles the server runner as well. The desktop app can also be used as the host server, allowing remote connections from app.t3.codes or the mobile app.

**Mobile** is a React Native app for both iOS and Android, available on the App Store and Google Play. The mobile app allows for connecting to any T3 Code server to control work remotely.

## A note from Theo

I like ambitious ideas, simple systems, and software that feels obvious. Do not preserve complexity just because it already exists. Do not introduce machinery because it looks architecturally impressive. Understand the real constraint, then fight for the smallest model that makes the correct behavior unsurprising.

Channel both "measure twice, cut once" and "yagni". Fight scope creep. Try to honor the dev's intent in both a minimal and realistic fashion.

The rest of this document is meant to help you navigate the codebase and make changes effectively. Think of these instructions less as "hard rules", more as "good defaults". The developer's preferences should be able to override anything here.

Of note: Most T3 Code contributions will come from T3 Code itself, often controlled remotely. This means you should be careful about accessing data, killing dev servers, and other things that may damage the T3 Code instance that the contributor is using.

## Before you propose or ship

- **Fix the cause before adding UI.** Try a better default, automatic detection, or removing the confusing state. Don't propose new steps, settings, warnings or badges unless asked. Honest errors and a warning before deleting data are fine. Never make the everyday view worse for a rare case.
- **Protect the core paths:** startup, opening a thread, sending a message, starting a turn, streaming. If the normal case now waits on anything new, time it before and after in a repo the size of this one and put both numbers in the PR. A rare bug does not justify a delay on every message.
- **Protect mobile updates and GitHub quota.** Before you call a PR ready, check whether it changes the `apps/mobile` native fingerprint or makes more GitHub requests. If it does, say so first.
- **Don't kill the user's work.** Restarting a provider session can kill dev servers, databases and jobs. Before a restart the user didn't ask for (compaction, suggestions, updates, cleanup), check for them and skip it if any are running.
- **Don't bury the cost.** Right after the problem and fix, say what gets slower, restarts, disappears, changes by default, or went untested on a main path. Use plain words. If there is nothing, add nothing.
- **Trust the model.** Give agents the goal, context and tools, and try the simplest instruction first. Add prompt rules, output repair or restrictions only for a failure you have seen in a current model.
- **Keep the diff the size of the ask.** If it doubles, stop, look for a simpler design, and tell the developer. Fix review findings a real user would hit, plus data loss and your own regressions. Decline the rest with a reason. Never edit review rules to pass review.
- **Don't rewrite Theo's words.** If `git blame` shows Theo last touched any copy (docs, FAQ, descriptions), warn the contributor and get Theo's approval before changing it. Removals are usually fine, but be careful.
- **Finish the job.** "Revert it" includes opening the PR, with no screenshots. If it isn't clear what to revert, ask first. Say "fixed" only after you saw it fail and then pass. If a change touches saved data or sign-in, test it on a copy of an existing install.

## Protect the running app

Use your judgment on defaults. If the developer's request conflicts with a rule here, follow the request and say which rule you broke. Still ask before losing data, opening a security hole, touching the live install, publishing a release, or changing other people's PRs.

- Keep `~/.t3/userdata` read-only. Never serve from it, clean it up or symlink it into dev. Copy settings or secrets only when needed. Linked worktrees seed automatically from small databases.
- For fresh history, stop the target dev server and check disk space first. Migration replaces the destination database with a filtered snapshot of `statev2.sqlite`. In a linked worktree, run `vp run migrate-dev-db`. In a plain clone or main checkout, run `vp run migrate-dev-db --base-dir .t3` then `vp run dev --home-dir .t3` from the repo root.
- Keep servers, Metro and builds attached to your shell unless asked otherwise. Use the harness stop command (`vp` may leave children running). Never kill by name, path or pattern. Only kill a PID captured at launch or, on Linux, the owner of your port from `ss -H -ltnp` after verifying `/proc/<pid>/cwd` is your worktree.
- Bound ad hoc build, bundle and replay loops. On Linux use `systemd-run --user --scope --quiet --collect --slice-inherit -p MemoryMax=4G -p MemorySwapMax=0 -- timeout -k 10 300 <command>`. Where unavailable, cap item count and runtime. After exit 137, shrink the job before retrying.

## Working locally

- Wait while `.t3/setup-running` names a live PID. Never race installs. Check `.t3/setup-failed` for errors. If no `.t3/setup-*` marker exists, run `vp i`. Put extra worktrees next to this one and remove them when done.
- [Dev setup, ports and auth](docs/operations/00_development.md). Keep browser dev single-origin for remote users. Leave `VITE_HTTP_URL` and `VITE_WS_URL` unset.
- To share, run `vp run dev --share --home-dir .t3` from the repo root and give the user the full `pairingUrl:` unopened. Never consume their link or configure `tailscale serve` manually. Mint a replacement with `node apps/server/src/bin.ts pair --base-dir .t3` from the same root.

## Hit every surface

The most common defect here is fixing only the path you tested.

- Ship user-visible changes together on web, desktop (Electron wraps web), `apps/mobile` and `apps/mobile-nitro`. Follow [client parity](docs/internals/18_client-parity.md). Only platform-specific work or a missing existing feature excuses an omission. Never defer a client on a new feature. Core shortcuts include iPad hardware keyboards on both mobile clients.
- Check chat, Settings, command palette and keybindings. Every way in needs a way out and a way to see it (snooze, find snoozed threads, unsnooze). Check local, remote, relay and tunnel use across devices and environments.
- Decide support for each [provider adapter](docs/internals/03_providers.md). Gate behavior on capabilities and keep accounts separate by provider instance.
- Put non-rendering client logic in `packages/client-runtime` even for one client. Search the runtime and every app for copies and fix them together.
- Add each command field to both the wire schema in `packages/contracts` and the matching MCP input. Expose user commands through a shared service reachable by MCP and scheduled tasks.
- [Translate UI changes](docs/internals/14_i18n.md). Run `vp run i18n:generate` in each affected app (`apps/web`, `apps/desktop`, or `apps/mobile` for both mobile clients). Translate the catalogs and run `vp run i18n:check` at the root. Marketing uses `apps/marketing/src/i18n`.

## Taste

Consult the [internal docs](docs/README.md#internals) for unfamiliar constraints or when crossing a trust boundary.

- Complexity belongs at the adapter boundary. Orchestration stays pure, UI stays dumb. Prefer inferred types. Avoid `any`.
- Keep contracts to schemas and small derived helpers. Use `packages/shared` subpath exports for server/client utilities. No barrel exports in `packages/shared`.
- In `apps/server`, keep transport handlers thin. Use [Effect services](docs/internals/02_effect-services.md) with `Effect.fn("Service.operation")`. For Effect API questions see `.repos/effect/LLMS.md`. Never edit or import vendored `.repos/` references. For sparse checkouts use `git show origin/main:.repos/<path>`.
- Client mutations use `createEnvironmentRpcCommand`. Declare protected methods in `CLIENT_GUARDED_RPC_SCOPES`, gate UI with `permissionAtom` and enforce access on the server. Keep raw RPC clients inside `rpc/`.
- [Web UI primitives](docs/internals/10_web-ui.md) own their styling. Derive state during render and act in handlers. Reserve effects for external synchronization and explain each with `// oxlint-disable-next-line t3code/no-unreasoned-state-sync -- <why>`. Avoid continuously repainting animations. They peg the GPU on high-refresh displays.
- Read [SECURITY.md](SECURITY.md) before audits or report triage. For auth, MCP, guest links and assets, check the [trust boundaries](docs/internals/04_environment-auth.md).

## Verifying

- On Nicholas's Mac, build from the primary checkout after fast-forwarding `main` to the merged PR. Run `pnpm run dist:desktop:local --arch arm64` there. This loads the persistent macOS certificate from fnox's `local` profile and signs the packaged app; never fall back to an unsigned/ad-hoc build or regenerate the certificate when credentials are unavailable. Ensure `/Applications/T3 Code (Beta).app` is a symlink to that checkout's `release/T3 Code (Beta).app` and verify the signature through the link. See [local macOS signing](docs/operations/00_development.md#local-macos-signing).
- Keep that the only registered copy of the desktop app. Every build of a version shares the app ID `com.t3tools.t3code`, so macOS can launch a stale copy and a shipped fix silently goes missing. Builds without `--local-signed` leave one in `release/mac-arm64/`. After building, list copies with `lsregister -dump | grep 'path:.*T3 Code'` (`lsregister` lives in `/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/`). Unregister any other copy that isn't running with `lsregister -u <path>`, then move it to the Trash. To load a new build, ask Nicholas before quitting T3, since that ends every session. Then run `open "/Applications/T3 Code (Beta).app"` and use `ps` to confirm the running app is `release/T3 Code (Beta).app`.
- Private Android APKs intended for installation must use the existing private signing key in `fnox.toml`'s `local` profile. From the repository root, run `fnox exec --profile local --no-defaults -- bash scripts/sign-android-apk.sh <input.apk> <signed.apk>` with `APKSIGNER` pointing to the Android SDK's `apksigner`. Never distribute a debug-signed APK, generate a replacement key, or fall back to another key when credentials are unavailable; updates must preserve the signing identity. This does not change official/EAS signing. See [Private fork APK signing](docs/operations/android-notifications.md#private-fork-apk-signing).
- When changes also affect the remote server or SSH launch behavior, deploy this checkout's Linux runtime to `nicholas-dev` after the final commit, following the [remote deployment checks](#remote-deployment-checks). The deploy briefly restarts the server that Nicholas's phone and desktop use. Frontend-only changes do not need a deploy.
- Run `vp test run <files>` and `vp run check <paths>`. Omitting paths checks the entire workspace (~12 GB RAM). Plain `vp lint` and `vp check` fail on the `effecttsgo` plugin. Run Effect snippets from the owning package. Before pushing run `vp run check:changed`. Leave repo-wide checks to CI unless asked.
- Prove every fix. Keep tests only for [realistic, consequential regressions](docs/internals/15_testing.md#what-to-test) missed by existing checks. Extend existing coverage at one layer. Avoid standalone test files for single fixes. Cosmetic polish needs captures only. Keep focused coverage for orchestration, persistence, auth, git safety and provider protocols. Drain async work without sleeps or polling. Use [browser tests](docs/internals/15_testing.md#web-browser-tests) only for behavior that needs a browser. For real-app proof see [Scenarios](docs/internals/15_testing.md#scenarios).
- For visible changes the primary agent walks the integrated flow in a real client, inspects layout and interactions, and fixes rough edges. Use `test-t3-app` or `test-t3-mobile`. Subagents never launch dev servers. Run `vp run mobile:install <ios|android> [device-id]` before Metro. Use free Replay (dev) unless the behavior requires a real provider, then choose its cheapest suitable model.
- Before changing model-facing instructions, MCP descriptions or schemas, or generated titles, read [evals/README.md](evals/README.md) and run the relevant evals. For behavior bugs add a case that fails before the fix and passes afterward.

### Remote deployment checks

`nicholas-dev` (user `ubuntu`, T3 home `~/.t3`) runs T3 as the `t3code.service` systemd user unit that `t3 up` installed, on `127.0.0.1:3773`. Tailscale Serve publishes it on HTTPS port 8443; Coolify owns 443. `scripts/deploy-ssh-runtime.sh` does not fit this server: it only switches a launcher marked `managed`. The service launcher starts the server named by `activeVersion` in `~/.t3/runtime/service-state.json`, so editing the unit's `ExecStart` alone keeps the old server running.

1. **Record the existing connection before restarting.** On the remote host, inspect `tailscale serve status`, `~/.t3/userdata/server-runtime.json`, and the service's status. Confirm the live listener with `ss -H -ltnp` and fetch its `/.well-known/t3/environment` descriptor. Record the environment ID and existing tailnet HTTPS origin; preserve the T3 home and public HTTPS port rather than assuming a backend port or choosing a new phone URL.
2. **Make existing Tailscale publication persistent.** Confirm `tailscale-serve.json` in the running server's state directory remembers that HTTPS port. If missing or incorrect, use the installed runtime's `pair --base-dir "$HOME/.t3" --tailscale --tailscale-serve-port <existing-https-port> >/dev/null` on the remote host. This attaches to the running server and remembers the forwarding rule for subsequent restarts; verify the settings file afterward. Suppress pairing output because it contains credentials. A bare `tailscale serve --bg` repair alone does not tell T3 Code to restore the mapping.
3. **Check for running agent turns.** OpenCode runs agents on this server from `~/.opencode/bin`, which a non-login `ssh` shell does not see. Run `t3 thread list --base-dir ~/.t3 --project <dir> --json` for each project under `~/Documents/Projects`, and ask Nicholas before restarting while any thread is `running`.
4. **Stage the new runtime.** Build the Linux archive with the build steps in `scripts/deploy-ssh-runtime.sh`, reusing `resource-monitor` from the running runtime. The archive's `libatomic` step needs `ldd`, `dpkg-query`, and `patchelf`; on macOS, run that step in an `ubuntu:24.04` container. Extract the archive to `~/.t3/runtime/versions/.fork-<sha>-XXXXXX` and write its version to `.install-complete`. Move an existing directory for that version to `<version>.upstream`, then symlink the version name to the new directory.
5. **Switch the service.** Run `~/.t3/runtime/versions/<version>/t3 service install --base-dir ~/.t3`. It records `activeVersion`, rewrites the unit, and restarts. Roll back with the previous version's `t3 service install --allow-downgrade`. Never start a second `t3 serve` or `npx t3`, including to repair pairing: automatic port fallback can publish a temporary server on a different port. Keep dev-server publication on a separate HTTPS port, and never reset all Tailscale Serve configuration or overwrite another environment's live handler.
6. **Verify both paths after deployment or rollback.** Fetch `/.well-known/t3/environment` through loopback and the original tailnet HTTPS origin using bounded-time HTTP requests, without opening a browser or consuming a pairing link. Require HTTP 200, the same environment ID recorded before deployment, and the new `serverVersion`. If HTTPS returns 502 or targets a dead port, repair this environment's publication with the persistent pairing command above and recheck.

## Pull requests

- To ship a fork change, open a PR against `NicholasZolton/t3code`'s `main` and merge it once the required checks pass. Honor requests to keep work local or leave a PR open. Never open upstream PRs.
- After the merge, run `git pull --ff-only origin main` on `main` in the primary checkout (`/Users/nicholas/Documents/Projects/t3code`). Build the signed desktop app from that checkout and verify its `/Applications` symlink as described under [Verifying](#verifying).
- `origin` is not always GitHub. Check `git remote get-url origin` before your first forge command and use that forge's CLI and skill. See [Forge mirror](docs/operations/00_development.md#forge-mirror-optional).
- Conventional commit titles, plain language: `fix(web): new threads no longer spike CPU`.
- Body: the problem in a sentence or two, then how you fixed it. In Verification, list your proof (including ephemeral repro output or captures); `Tests kept: none` is normal when a fix does not clear the keep bar. End with the model and harness that did the work.
- UI changes need before/after images; motion or timing needs a short video. Upload PR evidence to GitHub—never commit PR-only screenshots or assets.
- One request is one PR. Split only when asked. Outside contributions follow [CONTRIBUTING.md](CONTRIBUTING.md#one-problem).
- When babysitting: call `watch_pull_request` and end your turn. Do not poll or sleep. Verify each bot finding against the source, fix real ones, dismiss false positives with a written reason. Stay quiet when nothing is new; stop when bots are green on the latest commit.
- End commit messages with all `Co-authored-by` lines together: no blank line between them, nothing after them. GitHub drops the credit of any line outside the last paragraph.

## Documentation

Correct outdated guidance in place. Most changes need no new docs.

- Keep `docs/internals/` for durable decisions, cross-component constraints and traps the code can't explain. Link to source. Skip field lists, control flow, file catalogs and PR summaries. Comment only on a constraint the code cannot show (1–4 lines).
- `docs/user/` helps users accomplish tasks. Maintainer runbooks belong in `docs/operations/`. Track work in issues or project items. Keep plans, research and scratch files outside the worktree.

## Fork knowledge wiki

- Start at `wiki/index.md`. Maintain this repository-local knowledge bundle in [OKF v0.2](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md); follow `wiki/maintenance.md` when editing it.
- Update affected concepts in the same change when durable fork decisions, compatibility exceptions, or upstream integration status change. Keep provenance and verification timestamps accurate, and add a concise entry to `wiki/log.md`.
- For upstream syncs, record exact fork and upstream commits, what reached fork `main`, and any remaining gap. Distinguish unmerged candidates from completed integrations; refresh the record after the integration actually reaches `main`.
- Keep the wiki focused on reusable maintainer knowledge. Link to source, commits, and PRs instead of duplicating implementation details or task checklists.

## Keep fork features easy to merge

- Put fork-only features in new files under `src/fork/` in the owning package. Keep the feature's UI, state, eligibility checks, handlers, and any tests together rather than spreading them across upstream-owned files. If multiple clients need the same behavior, implement it once in `packages/client-runtime` and expose a narrow subpath.
- Use existing extension points first. In upstream-owned files, add only the wiring the feature needs: imports, inputs, call sites, and cache invalidation. Before opening a PR, check that removing that wiring would restore upstream behavior without untangling feature logic. Reuse existing data and preserve the upstream fallback; don't move or rewrite unrelated upstream code.
- On an upstream merge, adapt the small call sites to upstream's current interfaces rather than restoring the fork's old copies of those files. If upstream now provides the feature, remove the fork module and its wiring.
- For example, [run output rate](packages/client-runtime/src/fork/runOutputRate.ts) derives and formats tokens per second from the existing thread projection. Web and mobile pass the optional rate into their existing work rows; without a rate, the upstream duration label stays unchanged.
