import type { JSX } from "react";
import { Icon } from "../icons/Icon";
import { useTranslation } from "../ports/i18n";
import { useNav } from "./useNav";
import styles from "./MobileNav.module.css";

export function MobileNav(): JSX.Element {
  const { t } = useTranslation();
  const { sections, active, go } = useNav();

  return (
    <nav aria-label={t("ui.nav.label")} className={styles.nav} data-mobile-nav>
      {sections.map((section) => (
        <a
          key={section.id}
          href={`#${section.href}`}
          aria-label={section.label}
          aria-current={section.id === active ? "page" : undefined}
          className={styles.item}
          onClick={(event) => go(event, section.href)}
        >
          <Icon name={section.icon} size={20} />
          <span>{section.label}</span>
        </a>
      ))}
    </nav>
  );
}
