export const PULL_REQUEST_DIFF_VIEWED_KEY = "V";

type DiffReviewViewer = {
  getContainerElement(): HTMLElement | undefined;
  getRenderedItems(): readonly { id: string; element: HTMLElement }[];
};

type ReviewFile = { readonly fileKey: string; readonly path: string };

export function isPullRequestDiffViewedKey(event: KeyboardEvent): boolean {
  return (
    event.key.toUpperCase() === PULL_REQUEST_DIFF_VIEWED_KEY &&
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.repeat &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey
  );
}

export function getPullRequestDiffReviewStep(
  viewer: DiffReviewViewer,
  files: readonly ReviewFile[],
  isCurrentViewed: (path: string) => boolean,
): { current: ReviewFile; next: ReviewFile | undefined } | undefined {
  const bounds = viewer.getContainerElement()?.getBoundingClientRect();
  if (bounds === undefined) return;

  const visible = new Set(
    viewer.getRenderedItems().flatMap(({ id, element }) => {
      const rect = element.getBoundingClientRect();
      return rect.bottom > bounds.top && rect.top < bounds.bottom ? [id] : [];
    }),
  );
  const unread = files.filter(({ path }) => !isCurrentViewed(path));
  const index = unread.findIndex(({ fileKey }) => visible.has(fileKey));
  const current = unread[index];
  if (current !== undefined) return { current, next: unread[index + 1] };
}
