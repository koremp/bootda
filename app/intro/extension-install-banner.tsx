"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUpRight, X } from "lucide-react";
import { extensionStoreUrl } from "@/lib/extension-store";
import styles from "./intro.module.css";

const dismissalKey = "bootda.intro.extension-install-dismissed";

export default function ExtensionInstallBanner() {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(dismissalKey) === "1");
    } catch {
      // Keep the banner visible when browser storage is unavailable.
    }
  }, []);

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(dismissalKey, "1");
    } catch {
      // The banner stays hidden until the page is reloaded.
    }
  }

  if (dismissed) return null;

  return (
    <div className={styles.installBanner}>
      <p><strong>처음이신가요?</strong> 지원 내역을 자동으로 가져오려면 Chrome 확장을 설치하고 붙다 계정을 연결하세요.</p>
      <div className={styles.installActions}>
        <a
          className={styles.installButton}
          href={extensionStoreUrl}
          target="_blank"
          rel="noreferrer"
        >
          Chrome 확장 설치하기 <ArrowUpRight size={15} aria-hidden="true" />
          <span className="sr-only"> (새 탭)</span>
        </a>
        <a className={styles.installGuide} href="#account-connection">
          계정 연결 방법 <ArrowDown size={14} aria-hidden="true" />
        </a>
        <button type="button" className={styles.installDismiss} onClick={dismiss}>
          <X size={14} aria-hidden="true" /> 다시 보지 않기
        </button>
      </div>
    </div>
  );
}
