"use client";

import { toast, Toaster, ToastBar } from "react-hot-toast";
import styles from "./toaster.module.scss";

/**
 * The app's one toast host (react-hot-toast), styled with the design system:
 * a white floating card at the bottom centre with a dismiss button. Show
 * toasts with `toast.success(…)` or `toast.error(…)` from "react-hot-toast".
 */
export default function AppToaster() {
  return (
    <Toaster
      position="bottom-center"
      toastOptions={{
        duration: 6000,
        // Inline, so it replaces react-hot-toast's own inline defaults.
        style: {
          maxWidth: "min(560px, calc(100vw - 2 * var(--space-4)))",
          padding: "var(--space-2) var(--space-3)",
          border: "1px solid var(--line)",
          borderRadius: "var(--radius-md)",
          background: "var(--surface)",
          boxShadow: "var(--shadow-float)",
          color: "var(--ink)",
          font: "400 15px/1.5 var(--font-sans)",
        },
        success: { iconTheme: { primary: "var(--green)", secondary: "var(--surface)" } },
        error: { iconTheme: { primary: "var(--tu-red-deep)", secondary: "var(--surface)" } },
      }}
    >
      {(item) => (
        <ToastBar toast={item}>
          {({ icon, message }) => (
            <>
              {icon}
              {message}
              {item.type !== "loading" ? (
                <button
                  type="button"
                  className={styles.dismiss}
                  aria-label="Dismiss"
                  onClick={() => toast.dismiss(item.id)}
                >
                  <i className="bx bx-x" aria-hidden="true" />
                </button>
              ) : null}
            </>
          )}
        </ToastBar>
      )}
    </Toaster>
  );
}
