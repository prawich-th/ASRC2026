"use client";

import { useCallback, useEffect, useState } from "react";
import styles from "./workflow.module.scss";

type ToastState = { id: number; message: string; tone: "success" | "error" };

/** One toast at a time; it dismisses itself after a few seconds. */
export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const show = useCallback(
    (message: string, tone: ToastState["tone"] = "success") =>
      setToast({ id: Date.now(), message, tone }),
    [],
  );
  const dismiss = useCallback(() => setToast(null), []);
  return { toast, show, dismiss };
}

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastState | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;
  return (
    <div
      key={toast.id}
      className={`${styles.toast} ${styles[toast.tone]}`}
      role={toast.tone === "error" ? "alert" : "status"}
    >
      <i
        className={`bx ${toast.tone === "error" ? "bx-alert-circle" : "bx-check-circle"}`}
        aria-hidden="true"
      />
      <span>{toast.message}</span>
      <button type="button" aria-label="Dismiss" onClick={onDismiss}>
        <i className="bx bx-x" aria-hidden="true" />
      </button>
    </div>
  );
}
