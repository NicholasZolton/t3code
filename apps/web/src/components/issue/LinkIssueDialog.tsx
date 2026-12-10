import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { isStandaloneIssueLink, resolveIssueLinkTarget } from "@t3tools/client-runtime/issue-links";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { IssueTrackerConnectionList, ScopedThreadRef } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { useRef, useState } from "react";

import { useProjects, useThreadShell } from "~/state/entities";
import { issueEnvironment } from "~/state/issues";
import { issueTrackerEnvironment } from "~/state/issueTrackers";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { useAtomQueryRunner } from "~/state/use-atom-query-runner";

import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";

export function LinkIssueDialog({
  threadRef,
  isCurrent,
  onClose,
}: {
  readonly threadRef: ScopedThreadRef;
  readonly isCurrent: () => boolean;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const { environmentId, threadId } = threadRef;
  const projectId = useThreadShell(threadRef)?.projectId;
  const projects = useProjects().filter((project) => project.environmentId === environmentId);
  const loadTrackers = useAtomQueryRunner(issueTrackerEnvironment.connections, {
    reportFailure: false,
  });
  const loadIssue = useAtomQueryRunner(issueEnvironment.detail, { reportFailure: false });
  const linkIssue = useAtomCommand(threadEnvironment.linkIssue, { reportFailure: false });
  const inputRef = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urlLabel = gt`Issue URL`;

  async function linkByUrl(url: string): Promise<string | null> {
    let trackers: IssueTrackerConnectionList | undefined;
    if (isStandaloneIssueLink(url)) {
      const result = await loadTrackers({ environmentId, input: {} });
      if (result._tag === "Failure") {
        return (
          thrownErrorMessage(squashAtomCommandFailure(result), messages) ??
          gt`Could not load issue tracker connections.`
        );
      }
      trackers = result.value;
    }

    const target = resolveIssueLinkTarget({
      url,
      projects,
      preferredProjectId: projectId,
      trackers,
    });
    if (target === null) return gt`Enter an issue URL that this environment can open.`;
    if (!isCurrent()) return null;

    const detail = await loadIssue({ environmentId, input: target.ref });
    if (detail._tag === "Failure") {
      return (
        thrownErrorMessage(squashAtomCommandFailure(detail), messages) ??
        gt`Could not load the issue.`
      );
    }
    if (!isCurrent()) return null;

    const result = await linkIssue({
      environmentId,
      input: {
        ...target.ref,
        threadId,
        host: target.ref.host ?? detail.value.host,
        url: detail.value.url,
        displayKey: detail.value.displayKey,
        title: detail.value.title,
        source: "manual",
      },
    });
    return result._tag === "Failure"
      ? (thrownErrorMessage(squashAtomCommandFailure(result), messages) ??
          gt`Could not link the issue`)
      : null;
  }

  async function submit(): Promise<void> {
    if (submitting.current || url.trim().length === 0) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    const failure = await linkByUrl(url.trim());
    submitting.current = false;
    if (!isCurrent()) return;
    setPending(false);
    if (failure === null) onClose();
    else setError(failure);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogPopup initialFocus={inputRef}>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              <T>Link issue</T>
            </DialogTitle>
            <DialogDescription>
              <T>Paste an issue URL to attach it to this thread.</T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <Input
              ref={inputRef}
              type="url"
              aria-label={urlLabel}
              aria-invalid={error !== null}
              placeholder={urlLabel}
              value={url}
              readOnly={pending}
              onChange={(event) => {
                setUrl(event.target.value);
                setError(null);
              }}
            />
            {error !== null ? (
              <p role="alert" className="text-destructive text-xs">
                {error}
              </p>
            ) : null}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={pending}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" size="sm" disabled={pending || url.trim().length === 0}>
              {pending ? gt`Linking...` : gt({ context: "verb, button" })`Link`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
