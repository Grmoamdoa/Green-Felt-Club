type BrowserCrypto = {
  randomUUID?: () => string;
  getRandomValues?: Crypto["getRandomValues"];
};

/** Generate a secure RFC 4122 version 4 UUID in browser runtimes with or without randomUUID. */
export function createBrowserUuid(cryptoApi: BrowserCrypto | undefined = globalThis.crypto): string {
  const nativeRandomUuid = cryptoApi?.randomUUID;
  if (typeof nativeRandomUuid === "function") return nativeRandomUuid.call(cryptoApi);

  if (!cryptoApi || typeof cryptoApi.getRandomValues !== "function") {
    throw new Error("Secure UUID generation is unavailable in this browser.");
  }

  const bytes = new Uint8Array(16);
  cryptoApi.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
