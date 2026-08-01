export const TEMPORARY_CREATE_DIAGNOSTICS_ENABLED = true;
export const CREATE_DIAGNOSTICS_QUERY = "gfc-debug";

export type DiagnosticValue = string | number | boolean | null | undefined;
export type DiagnosticDetails = Record<string, DiagnosticValue>;

export type CreateDiagnosticEvent = {
  id: number;
  elapsedMs: number;
  code: string;
  details: DiagnosticDetails;
};

export function isCreateDiagnosticsEnabled() {
  if (!TEMPORARY_CREATE_DIAGNOSTICS_ENABLED || typeof window === "undefined") return false;
  const value = new URLSearchParams(window.location.search).get(CREATE_DIAGNOSTICS_QUERY);
  return value === "1" || value === "true" || value === "yes";
}

export function sanitizeDiagnosticText(value: unknown, maxLength = 240) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "(empty)";
  return text
    .replace(/Bearer\s+[^\s,'"}]+/gi, "Bearer [redacted]")
    .replace(/((?:["']?)(?:authorization|cookie|set-cookie|token|secret|password|recovery(?:capability|key)?|csrf(?:token)?|idempotency[-_ ]?key)(?:["']?\s*[:=]\s*))(?:(?:"[^"]*")|(?:'[^']*')|[^,;}\s]+)/gi, "$1[redacted]")
    .slice(0, maxLength);
}

function formatValue(value: DiagnosticValue) {
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (value === null || value === undefined) return "(none)";
  return sanitizeDiagnosticText(value, 180);
}

export function formatDiagnosticReport(events: CreateDiagnosticEvent[], context: DiagnosticDetails = {}) {
  const contextLines = Object.entries(context).map(([key, value]) => `  ${key}=${formatValue(value)}`);
  const eventLines = events.map((event) => {
    const detailLines = Object.entries(event.details)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${key}=${formatValue(value)}`);
    return `  +${String(Math.max(0, Math.round(event.elapsedMs))).padStart(5, "0")}ms ${sanitizeDiagnosticText(event.code, 80)}${detailLines.length ? ` ${detailLines.join(" ")}` : ""}`;
  });
  return [
    "TEMPORARY CREATE TABLE DIAGNOSTICS",
    "Debug-only capture. Values are sanitized; no secrets, tokens, cookies, or recovery keys should appear.",
    "",
    "CONTEXT",
    ...(contextLines.length ? contextLines : ["  (none)" ]),
    "",
    "EVENTS",
    ...(eventLines.length ? eventLines : ["  (none)" ]),
  ].join("\n");
}
