export const DEFAULT_CORE_BASE_URL = "nuvo-core://local";

export function resolveCoreBaseUrl(value: unknown): string {
  if (value === undefined || value === null || value === "") return DEFAULT_CORE_BASE_URL;
  if (typeof value !== "string") throw new TypeError("nuvoRuntime.coreBaseUrl must be a URL");

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError("nuvoRuntime.coreBaseUrl must be a URL");
  }

  const isDesktopScheme = url.protocol === "nuvo-core:" && url.hostname === "local";
  const isLoopbackHttp =
    (url.protocol === "http:" || url.protocol === "https:") && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if ((!isDesktopScheme && !isLoopbackHttp) || url.username || url.password || url.search || url.hash) {
    throw new TypeError("nuvoRuntime.coreBaseUrl must use nuvo-core://local or a loopback HTTP URL");
  }

  return url.href.replace(/\/+$/, "");
}

export const CORE_BASE_URL = resolveCoreBaseUrl(typeof window === "undefined" ? undefined : window.nuvoRuntime?.coreBaseUrl);
