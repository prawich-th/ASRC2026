"use client";

import Button from "@/components/form/button";
import { TextAreaField } from "@/components/form/Form";
import Modal from "@/components/layout/modal";
import { errorMessage } from "@/lib/errorMessage";
import { useState, type ReactNode } from "react";
import styles from "./workflow.module.scss";

/**
 * A confirmation dialog with one text field, used for every workflow action:
 * withdraw, request a correction, request revision, decline and so on.
 */
export default function TextDialog({
  title,
  description,
  label,
  placeholder,
  required = false,
  maxLength = 1000,
  confirmLabel,
  destructive = false,
  admin = false,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  description?: ReactNode;
  label: string;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  confirmLabel: string;
  /** Irreversible actions use the destructive button. */
  destructive?: boolean;
  /** Inside the admin portal the main action is green. */
  admin?: boolean;
  /** Resolves when done; throws to keep the dialog open with the error. */
  onConfirm: (text: string) => Promise<void>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const missing = required && !text.trim();

  async function confirm() {
    if (missing) {
      setError(`${label} is required.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onConfirm(text.trim());
    } catch (caught) {
      setError(errorMessage(caught, "Something went wrong. Please try again."));
      setBusy(false);
    }
  }

  return (
    <Modal open title={title} description={description} onClose={busy ? () => {} : onClose}>
      <form
        className={styles.dialogForm}
        onSubmit={(event) => {
          event.preventDefault();
          void confirm();
        }}
      >
        {children}
        <TextAreaField
          id="workflow-dialog-text"
          label={required ? label : `${label} (optional)`}
          placeholder={placeholder}
          value={text}
          maxLength={maxLength}
          required={required}
          autoFocus
          errorMessage={error || undefined}
          onChange={(event) => setText(event.target.value)}
        />
        <span className={styles.counter} aria-live="polite">
          {text.length}/{maxLength}
        </span>
        <div className={styles.dialogActions}>
          <Button type="button" className="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            className={destructive ? "destructive" : admin ? "green" : "primary"}
            disabled={busy}
          >
            {busy ? "Working…" : confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
