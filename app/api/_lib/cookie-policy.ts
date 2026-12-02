export function secureCookieAttribute(requestUrl: string): string {
  return new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
}
