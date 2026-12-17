import type { JSX } from "react";
import { Cover } from "../../components/Cover";
import styles from "./Mosaic.module.css";

export interface MosaicProps {
  tiles: string[];
  size: number;
  radius: number;
  gap: number;
}

export function Mosaic({ tiles, size, radius, gap }: MosaicProps): JSX.Element {
  return (
    <span className={styles.mosaic} style={{ width: size, height: size, borderRadius: radius, gap }}>
      {[0, 1, 2, 3].map((slot) =>
        tiles.length > 0 ? (
          <Cover key={slot} src={tiles[slot % tiles.length]} size={Math.ceil(size / 2)} radius={0} alt="" />
        ) : (
          <span key={slot} className={styles.empty} />
        ),
      )}
    </span>
  );
}
