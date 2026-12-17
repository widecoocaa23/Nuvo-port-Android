import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { fetchAndroidCoverBlob } from "@/data/covers/android";
import { Cover } from "./Cover";

vi.mock("@/data/covers/android", () => ({ fetchAndroidCoverBlob: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function draw(element: React.ReactElement): HTMLSpanElement {
  const host = document.createElement("div");
  act(() => createRoot(host).render(element));
  return host.firstElementChild as HTMLSpanElement;
}

describe("Cover", () => {
  it("is one plain tint box: rounded by its size, round only when asked", () => {
    const square = draw(<Cover src="https://example.com/a.jpg" size={48} />);
    expect(square.classList).toHaveLength(1);
    expect(square.style.borderRadius).not.toBe("50%");
    expect(square.hasAttribute("data-spinning")).toBe(false);
    expect(draw(<Cover src="https://example.com/a.jpg" size={48} shape="circle" />).style.borderRadius).toBe("50%");
  });

  it("loads Android daemon covers through the native bridge and displays a blob URL", async () => {
    const priorRuntime = window.nuvoRuntime;
    const priorCreateObjectURL = URL.createObjectURL;
    const priorRevokeObjectURL = URL.revokeObjectURL;
    const createObjectURL = vi.fn(() => "blob:android-cover");
    const revokeObjectURL = vi.fn();
    const host = document.createElement("div");
    const root = createRoot(host);

    window.nuvoRuntime = { platform: "android" };
    vi.mocked(fetchAndroidCoverBlob).mockResolvedValue(new Blob(["image"]));
    vi.stubGlobal("IntersectionObserver", undefined);
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });

    try {
      await act(async () => {
        root.render(<Cover src="https://example.com/a.jpg" size={48} />);
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(fetchAndroidCoverBlob).toHaveBeenCalledWith(expect.stringContaining("/v1/covers?"));
      expect(host.querySelector("img")?.getAttribute("src")).toBe("blob:android-cover");
    } finally {
      act(() => root.unmount());
      window.nuvoRuntime = priorRuntime;
      vi.mocked(fetchAndroidCoverBlob).mockReset();
      vi.unstubAllGlobals();
      Object.defineProperty(URL, "createObjectURL", { configurable: true, value: priorCreateObjectURL });
      Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: priorRevokeObjectURL });
    }
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:android-cover");
  });
});
