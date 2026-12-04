"use client";

import { quoteSnippet } from "@/lib/abstractComments";
import { ReactNode } from "react";
import styles from "./comments.module.scss";

export type CommentListItem = {
  id: string;
  quote: string;
  text: string;
  /** False when the quoted text is no longer in the abstract. */
  placed: boolean;
  start: number;
};

/** Of the highlights under a click, the one after the active one. */
export function nextHighlight(ids: string[], active: string | null): string {
  const index = active ? ids.indexOf(active) : -1;
  return ids[(index + 1) % ids.length];
}

/** Scrolls the highlight or the list entry for a comment into view. */
export function focusHighlight(id: string, target: "mark" | "comment") {
  const element =
    target === "mark"
      ? document.querySelector(`mark[data-comment-ids~="${CSS.escape(id)}"]`)
      : document.getElementById(`comment-${id}`);
  element?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/**
 * Comments in the order their highlights appear, then those whose text has
 * since changed. Choosing one activates its highlight.
 */
export default function CommentList<T extends CommentListItem>({
  items,
  active,
  onActivate,
  renderMeta,
  renderBody,
}: {
  items: ReadonlyArray<T>;
  active: string | null;
  onActivate: (id: string) => void;
  renderMeta?: (item: T) => ReactNode;
  renderBody?: (item: T) => ReactNode;
}) {
  const sorted = [...items].sort((a, b) => a.start - b.start);
  return (
    <ol className={styles.list}>
      {sorted.map((item) => (
        <li
          key={item.id}
          id={`comment-${item.id}`}
          className={styles.item}
          data-active={active === item.id ? "true" : undefined}
        >
          <button
            type="button"
            className={styles.quote}
            disabled={!item.placed}
            aria-label={`Show the highlighted text: ${quoteSnippet(item.quote, 80)}`}
            onClick={() => {
              onActivate(item.id);
              focusHighlight(item.id, "mark");
            }}
          >
            “{quoteSnippet(item.quote)}”
          </button>
          {!item.placed ? (
            <p className={styles.stale}>This text has changed since the comment was made.</p>
          ) : null}
          {renderBody ? renderBody(item) : <p className={styles.text}>{item.text}</p>}
          {renderMeta ? <div className={styles.meta}>{renderMeta(item)}</div> : null}
        </li>
      ))}
    </ol>
  );
}
