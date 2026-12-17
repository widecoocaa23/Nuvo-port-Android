import { useEffect, useRef, useState, type JSX } from "react";
import { CORE_BASE_URL } from "@/data/core/request";
import { fetchAndroidCoverBlob } from "@/data/covers/android";
import { coverRadius } from "../geometry";
import { coverSrc } from "../ports/covers";
import styles from "./Cover.module.css";

export interface CoverProps {
  src: string;
  size: number;
  shape?: "square" | "circle";
  radius?: number;
  alt?: string;
  fetchPriority?: "low" | "high" | "auto";
}

/** A single late retry handles transient image-service errors without hammering the CDN. */
const RETRY_MS = 250;
const COVER_ROOT_MARGIN = "128px";

interface Failure {
  url: string;
  attempt: number;
}

export function Cover({ src, size, shape = "square", radius, alt = "", fetchPriority }: CoverProps): JSX.Element {
  const url = coverSrc(src, size, window.devicePixelRatio);
  const nativeBridge = window.nuvoRuntime?.platform === "android" && url.startsWith(`${CORE_BASE_URL}/`);
  const wrapper = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(!nativeBridge);
  const [bridged, setBridged] = useState<{ requestUrl: string; imageUrl: string } | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const attempt = failure?.url === url ? failure.attempt : 0;
  const imageUrl = nativeBridge ? (bridged?.requestUrl === url ? bridged.imageUrl : "") : url;

  useEffect(() => {
    if (!nativeBridge || visible) return;
    if (typeof IntersectionObserver === "undefined" || !wrapper.current) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: COVER_ROOT_MARGIN },
    );
    observer.observe(wrapper.current);
    return () => observer.disconnect();
  }, [nativeBridge, visible]);

  useEffect(() => {
    if (!nativeBridge || !visible || attempt >= 2) return;
    const controller = new AbortController();
    let imageUrl: string | null = null;
    let retryTimer: number | null = null;
    void fetchAndroidCoverBlob(url)
      .then((blob) => {
        if (controller.signal.aborted) return;
        imageUrl = URL.createObjectURL(blob);
        setBridged({ requestUrl: url, imageUrl });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.warn("[cover] artwork request failed", error);
        if (attempt === 0) retryTimer = window.setTimeout(() => setFailure({ url, attempt: 1 }), RETRY_MS);
        else setFailure({ url, attempt: 2 });
      });
    return () => {
      controller.abort();
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [attempt, nativeBridge, url, visible]);

  const style = {
    width: size,
    height: size,
    borderRadius: shape === "circle" ? "50%" : (radius ?? coverRadius(size)),
  };

  return (
    <span className={styles.cover} style={style} ref={wrapper}>
      {imageUrl && attempt < 2 ? (
        <img
          key={attempt}
          ref={showIfCached}
          className={styles.image}
          src={imageUrl}
          alt={alt}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          fetchPriority={fetchPriority}
          draggable={false}
          onLoad={(event) => {
            event.currentTarget.dataset.loaded = "";
          }}
          onError={() => {
            const next = { url, attempt: attempt + 1 };
            if (next.attempt < 2) window.setTimeout(() => setFailure(next), RETRY_MS);
            else setFailure(next);
          }}
        />
      ) : null}
    </span>
  );
}

function showIfCached(image: HTMLImageElement | null) {
  if (image?.complete && image.naturalWidth > 0) image.dataset.loaded = "";
}
