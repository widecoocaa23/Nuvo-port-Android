import { CORE_BASE_URL } from "@/data/core/request";
import { coverUrl } from "@/data/covers/coverUrl";
import { fetchAndroidCoverBlob } from "@/data/covers/android";
import { paletteFrom, type Palette } from "./render/palette";

const PALETTE_PX = 32;
const COVER_PX = 512;

export interface LoadedCover {
  bitmap: ImageBitmap;
  palette: Palette;
}

export function centreSquare(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side };
}

// the page policy names few picture hosts, so every outside cover comes through the core's cache
export async function loadCover(url: string): Promise<LoadedCover> {
  let source = coverUrl(CORE_BASE_URL, url, COVER_PX, 1);
  if (!source) throw new Error("no cover");
  let objectUrl: string | null = null;
  if (window.nuvoRuntime?.platform === "android" && !url.startsWith("data:")) {
    objectUrl = URL.createObjectURL(await fetchAndroidCoverBlob(source));
    source = objectUrl;
  }

  const image = new Image();
  if (!objectUrl) image.crossOrigin = "anonymous";
  image.src = source;
  try {
    await image.decode();
    const { x, y, side } = centreSquare(image.naturalWidth, image.naturalHeight);
    const small = new OffscreenCanvas(PALETTE_PX, PALETTE_PX).getContext("2d")!;
    small.drawImage(image, x, y, side, side, 0, 0, PALETTE_PX, PALETTE_PX);
    const palette = paletteFrom(small.getImageData(0, 0, PALETTE_PX, PALETTE_PX).data);
    const bitmap = await createImageBitmap(image, x, y, side, side, { resizeWidth: COVER_PX, resizeHeight: COVER_PX, resizeQuality: "high" });
    return { bitmap, palette };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
