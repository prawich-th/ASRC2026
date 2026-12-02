"use client";

import { RESEARCH_CATEGORY_LABELS } from "@/lib/abstractForm";
import { formatIctDate } from "@/lib/abstractWorkflow";
import { ABSTRACT_RESEARCH_CATEGORIES } from "@/lib/formOptions";
import { REVIEW_TAB_LABELS, REVIEW_TABS, ReviewTab } from "@/lib/review";
import type { AbstractResearchCategory } from "@/lib/abstractForm";
import styles from "./review.module.scss";

export type QueueItem = {
  _id: string;
  code: string;
  title: string;
  submitterName: string;
  submittedAt?: number;
};

export const EMPTY_TAB_MESSAGES: Record<ReviewTab, string> = {
  pending: "No abstracts waiting for review.",
  sent_back: "No abstracts are waiting on their authors.",
  decided: "No decisions yet.",
};

function formatCount(count: number | undefined) {
  if (count === undefined) return "–";
  return count >= 1000 ? "999+" : String(count);
}

/** The review queue column: tabs, search, study-type filter and the list. */
export default function ReviewQueue({
  items,
  selectedId,
  tab,
  counts,
  search,
  researchCategory,
  onTabChange,
  onSearchChange,
  onResearchCategoryChange,
  onSelect,
}: {
  items: ReadonlyArray<QueueItem> | undefined;
  selectedId: string | undefined;
  tab: ReviewTab;
  counts: Record<ReviewTab, number> | undefined;
  search: string;
  researchCategory: AbstractResearchCategory | "";
  onTabChange: (tab: ReviewTab) => void;
  onSearchChange: (search: string) => void;
  onResearchCategoryChange: (value: AbstractResearchCategory | "") => void;
  onSelect: (id: string) => void;
}) {
  return (
    <nav className={`${styles.panel} ${styles.queue}`} aria-label="Review queue">
      <div className={styles.queueHead}>
        <h2>Review queue</h2>
        <div className={styles.segmented} role="tablist" aria-label="Queue">
          {REVIEW_TABS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => onTabChange(value)}
            >
              {REVIEW_TAB_LABELS[value]}
              <span>{formatCount(counts?.[value])}</span>
            </button>
          ))}
        </div>
        <input
          className={styles.control}
          type="search"
          aria-label="Search the queue"
          placeholder="Title, ID, author or keyword"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
        <select
          className={styles.control}
          aria-label="Type of study"
          value={researchCategory}
          onChange={(event) =>
            onResearchCategoryChange(event.target.value as AbstractResearchCategory | "")
          }
        >
          <option value="">All types of study</option>
          {ABSTRACT_RESEARCH_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {RESEARCH_CATEGORY_LABELS[value]}
            </option>
          ))}
        </select>
      </div>
      {items === undefined ? (
        <p className={styles.queueEmpty}>Loading…</p>
      ) : items.length === 0 ? (
        <p className={styles.queueEmpty}>
          {search || researchCategory ? "Nothing matches." : EMPTY_TAB_MESSAGES[tab]}
        </p>
      ) : (
        <ul className={styles.queueList}>
          {items.map((item) => (
            <li key={item._id}>
              <button
                type="button"
                className={styles.queueItem}
                aria-current={item._id === selectedId ? "true" : undefined}
                onClick={() => onSelect(item._id)}
              >
                <span className={styles.itemTop}>
                  <strong>{item.code}</strong>
                  <span>{item.submittedAt ? formatIctDate(item.submittedAt) : ""}</span>
                </span>
                <span className={styles.itemTitle}>{item.title || "Untitled abstract"}</span>
                <span className={styles.itemSubmitter}>{item.submitterName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
