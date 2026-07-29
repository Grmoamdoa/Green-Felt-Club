export function etag(version: number): string {
  return `"v${version}"`;
}

function weakTagValue(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith("W/") ? trimmed.slice(2) : trimmed;
}

export function ifNoneMatchMatches(header: string | null, currentTag: string): boolean {
  if (!header) return false;
  const current = weakTagValue(currentTag);
  return header.split(",").some((candidate) => {
    const trimmed = candidate.trim();
    return trimmed === "*" || weakTagValue(trimmed) === current;
  });
}
