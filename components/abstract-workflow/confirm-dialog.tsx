"use client";

import Button from "@/components/form/button";
import Modal from "@/components/layout/modal";
import { errorMessage } from "@/lib/errorMessage";
import { useState } from "react";
import styles from "./workflow.module.scss";

/** A yes/no confirmation built on the shared Modal (focus trap, Escape). */
export default function ConfirmDialog({
  title,
  body,
  confirmLabel,
  tone,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  /** `green` for admin actions, `destructive` for irreversible ones. */
  tone: "green" | "destructive";
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (caught) {
      setError(errorMessage(caught, "Something went wrong. Please try again."));
      setBusy(false);
    }
  }

  return (
    <Modal open title={title} description={body} onClose={busy ? () => {} : onClose}>
      <div className={styles.dialogForm}>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.dialogActions}>
          <Button type="button" className="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            className={tone}
            disabled={busy}
            autoFocus
            onClick={() => void confirm()}
          >
            {busy ? "Sending…" : confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
