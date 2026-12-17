import { describe, expect, it } from "vitest";
import { DEFAULT_CORE_BASE_URL, resolveCoreBaseUrl } from "./baseUrl";

describe("resolveCoreBaseUrl", () => {
  it("keeps the desktop core URL when the host does not provide one", () => {
    expect(resolveCoreBaseUrl(undefined)).toBe(DEFAULT_CORE_BASE_URL);
  });

  it("accepts a loopback URL provided by a native host and removes trailing slashes", () => {
    expect(resolveCoreBaseUrl("http://127.0.0.1:43125/core/")).toBe("http://127.0.0.1:43125/core");
  });

  it("rejects remote or credential-bearing URLs", () => {
    expect(() => resolveCoreBaseUrl("https://example.com")).toThrow(TypeError);
    expect(() => resolveCoreBaseUrl("http://user:pass@127.0.0.1:43125")).toThrow(TypeError);
  });
});
