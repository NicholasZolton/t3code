import { searchItems } from "@t3tools/shared/weightedSearch";

const ICON_SEARCH_LIMIT = 60;

export function searchIconNames(
  names: ReadonlyArray<string>,
  query: string,
): ReadonlyArray<string> | undefined {
  const filter = query.trim().toLowerCase().replaceAll(/\s+/g, "-");
  if (!filter) return undefined;
  return searchItems(names, filter, (name) => [name], ICON_SEARCH_LIMIT);
}
