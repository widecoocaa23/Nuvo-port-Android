import { CapacitorHttp } from "@capacitor/core";
import { CORE_BASE_URL } from "@/data/core/request";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const EXACT_CDN_HOSTS = new Set([
  "i1.sndcdn.com",
  "i2.sndcdn.com",
  "i3.sndcdn.com",
  "i4.sndcdn.com",
  "img.sndcdn.com",
  "a1.sndcdn.com",
  "yt3.ggpht.com",
  "i.ytimg.com",
  "is1-ssl.mzstatic.com",
  "is2-ssl.mzstatic.com",
  "is3-ssl.mzstatic.com",
  "is4-ssl.mzstatic.com",
  "is5-ssl.mzstatic.com",
]);

function coreRequest(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol === "nuvo-core:" && url.hostname === "local") {
    url = new URL(`${CORE_BASE_URL}${url.pathname}${url.search}`);
  }

  const base = new URL(CORE_BASE_URL);
  const basePath = base.pathname.replace(/\/+$/, "");
  const withinCore = url.origin === base.origin && (basePath === "" || url.pathname === basePath || url.pathname.startsWith(`${basePath}/`));
  return withinCore ? url : null;
}

function isAllowedCdn(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    (!url.port || url.port === "443") &&
    (EXACT_CDN_HOSTS.has(host) || host.endsWith(".googleusercontent.com"))
  );
}

function requestTarget(input: string): { url: URL; kind: "cdn" | "core" } {
  const core = coreRequest(input);
  if (core) {
    const base = new URL(CORE_BASE_URL);
    const basePath = base.pathname.replace(/\/+$/, "");
    if (core.pathname === `${basePath}/v1/covers` || (basePath === "" && core.pathname === "/v1/covers")) {
      const source = core.searchParams.get("src");
      if (!source) throw new Error("cover source is missing");
      const url = new URL(source);
      if (!isAllowedCdn(url)) throw new Error("cover source host is not allowed");
      return { url, kind: "cdn" };
    }
    return { url: core, kind: "core" };
  }

  const url = new URL(input);
  if (!isAllowedCdn(url)) throw new Error("cover source host is not allowed");
  return { url, kind: "cdn" };
}

function responseHeader(response: { headers: Record<string, string> }, name: string): string | undefined {
  const key = Object.keys(response.headers).find((entry) => entry.toLowerCase() === name);
  return key ? response.headers[key] : undefined;
}

function imageBlob(data: unknown, contentType: string): Blob {
  if (data instanceof Blob) return data;
  if (data instanceof ArrayBuffer) return new Blob([data], { type: contentType });
  if (typeof data !== "string") throw new Error("cover response had no image data");

  const base64 = data.replace(/^data:[^,]*;base64,/i, "");
  if (!base64 || base64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) {
    throw new Error("cover image exceeds the size limit");
  }
  const binary = atob(base64);
  if (binary.length > MAX_IMAGE_BYTES) throw new Error("cover image exceeds the size limit");
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes.buffer], { type: contentType });
}

export async function fetchAndroidCoverBlob(input: string): Promise<Blob> {
  const target = requestTarget(input);
  let url = target.url;

  for (let redirects = 0; ; redirects += 1) {
    const response = await CapacitorHttp.get({
      url: url.href,
      responseType: "blob",
      connectTimeout: 5000,
      readTimeout: 10000,
      disableRedirects: true,
    });

    if (response.status >= 300 && response.status < 400) {
      if (redirects >= MAX_REDIRECTS) throw new Error("cover request redirected too many times");
      const location = responseHeader(response, "location");
      if (!location) throw new Error("cover redirect did not include a destination");
      const next = new URL(location, url);
      if (target.kind === "cdn" ? !isAllowedCdn(next) : coreRequest(next.href) === null) {
        throw new Error("cover redirect destination is not allowed");
      }
      url = next;
      continue;
    }

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`cover request failed (${response.status})`);
    }
    const contentType = responseHeader(response, "content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (!contentType?.startsWith("image/")) throw new Error("cover response was not an image");
    return imageBlob(response.data, contentType);
  }
}
