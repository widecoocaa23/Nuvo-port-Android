import { CapacitorHttp } from "@capacitor/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CORE_BASE_URL } from "@/data/core/request";
import { fetchAndroidCoverBlob } from "./android";

vi.mock("@capacitor/core", () => ({ CapacitorHttp: { get: vi.fn() } }));

const get = vi.mocked(CapacitorHttp.get);

afterEach(() => vi.resetAllMocks());

describe("fetchAndroidCoverBlob", () => {
  it("uses the native HTTP bridge for an allowlisted CDN source and returns an image blob", async () => {
    get.mockResolvedValue({
      url: "https://yt3.googleusercontent.com/cover=w512-h512",
      status: 200,
      headers: { "content-type": "image/jpeg" },
      data: "aW1hZ2U=",
    });

    const blob = await fetchAndroidCoverBlob("https://yt3.googleusercontent.com/cover=w512-h512");

    expect(get).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://yt3.googleusercontent.com/cover=w512-h512",
        responseType: "blob",
        disableRedirects: true,
      }),
    );
    expect(blob.type).toBe("image/jpeg");
    expect(await blob.text()).toBe("image");
  });

  it("unwraps the core cover URL but rejects hosts outside the CDN allowlist", async () => {
    get.mockResolvedValue({
      url: "https://i.ytimg.com/vi/test/hqdefault.jpg",
      status: 200,
      headers: { "content-type": "image/jpeg" },
      data: "aW1hZ2U=",
    });
    const coverUrl = `${CORE_BASE_URL}/v1/covers?src=${encodeURIComponent("https://i.ytimg.com/vi/test/hqdefault.jpg")}&size=256`;

    await fetchAndroidCoverBlob(coverUrl);

    expect(get).toHaveBeenCalledWith(expect.objectContaining({ url: "https://i.ytimg.com/vi/test/hqdefault.jpg" }));
    await expect(fetchAndroidCoverBlob("https://example.com/cover.jpg")).rejects.toThrow("not allowed");
  });

  it("does not follow a redirect to a host outside the allowlist", async () => {
    get.mockResolvedValue({
      url: "https://i.ytimg.com/vi/test/hqdefault.jpg",
      status: 302,
      headers: { location: "https://example.com/cover.jpg" },
      data: "",
    });

    await expect(fetchAndroidCoverBlob("https://i.ytimg.com/vi/test/hqdefault.jpg")).rejects.toThrow("not allowed");
    expect(get).toHaveBeenCalledTimes(1);
  });
});
