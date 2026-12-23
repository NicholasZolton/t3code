import type { PullRequestReviewCommentDraft } from "@t3tools/contracts/pullRequest";
import { useGT, useMessages } from "gt-react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useRef } from "react";

import { getReviewPositionAnchor } from "~/components/pullRequest/pullRequestDiff.logic";
import {
  ANCHORED_COPY_TOAST_TIMEOUT_MS,
  showAnchoredCopyErrorToast,
} from "~/components/ui/anchoredCopyToast";
import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";

type CopyableReviewComment = Omit<PullRequestReviewCommentDraft, "oldPath"> & {
  readonly oldPath?: string | null | undefined;
};

function formatLines(
  start: ReturnType<typeof getReviewPositionAnchor>,
  end: ReturnType<typeof getReviewPositionAnchor>,
): string {
  if (start.side !== end.side) {
    const describe = ({ line, side }: typeof start): string =>
      `${line} (${side === "left" ? "old" : "new"})`;
    return `${describe(start)} to ${describe(end)}`;
  }
  const lines = start.line === end.line ? `${end.line}` : `${start.line}-${end.line}`;
  return end.side === "left" ? `${lines} (old)` : lines;
}

function formatComment({
  path,
  oldPath,
  position,
  startPosition,
  body,
}: CopyableReviewComment): string {
  const end = getReviewPositionAnchor(position);
  const start = startPosition === undefined ? end : getReviewPositionAnchor(startPosition);
  const filePath = start.side === "left" && end.side === "left" ? (oldPath ?? path) : path;
  // oxlint-disable-next-line t3code/no-untranslated-copy -- plain-text context for pasting into an agent
  return `Path: ${filePath}\nLines: ${formatLines(start, end)}\n\n${body}`;
}

export function CopyPullRequestCommentsButton({
  comments,
  all = false,
}: {
  readonly comments: ReadonlyArray<CopyableReviewComment>;
  readonly all?: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const ref = useRef<HTMLButtonElement>(null);
  const { copyToClipboard, isCopied } = useCopyToClipboard({
    onError: (error) => showAnchoredCopyErrorToast(ref, error, m),
    timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
  });
  const label = all ? gt`Copy all pending comments` : gt`Copy comment`;
  const feedback = isCopied ? gt`Copied` : label;
  return (
    <SharedTooltipTrigger
      render={
        <Button
          ref={ref}
          size="icon-xs"
          variant="ghost-muted"
          aria-label={feedback}
          disabled={comments.length === 0}
          onClick={() => copyToClipboard(comments.map(formatComment).join("\n\n"))}
        />
      }
      label={feedback}
    >
      {isCopied ? <CheckIcon className="text-success" aria-hidden /> : <CopyIcon aria-hidden />}
    </SharedTooltipTrigger>
  );
}
