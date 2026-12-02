"use client";

import StatusBadge from "@/components/abstract-workflow/status-badge";
import Button from "@/components/form/button";
import LoadingScreen from "@/components/layout/loading-screen";
import { api } from "@/convex/_generated/api";
import { getCategoryLabel } from "@/lib/abstractDisplay";
import { normalizeStatus } from "@/lib/abstractWorkflow";
import { useQuery } from "convex/react";
import Link from "next/link";
import styles from "../profile.module.scss";

export default function MyAbstractsPage() {
  const abstracts = useQuery(api.abstracts.listMine);

  return (
    <div className={styles.inner}>
      <div className={styles.pageHeader}>
        <div>
          <h1>My abstracts</h1>
          <p>Drafts, submissions and review decisions for your abstracts.</p>
        </div>
        <Link href="/abstracts/submit">
          <Button className="primary" type="button">
            Submit New
          </Button>
        </Link>
      </div>

      <section className={styles.card}>
        {abstracts === undefined ? (
          <LoadingScreen variant="inline" what="your abstracts" />
        ) : abstracts.length === 0 ? (
          <p className={styles.emptyState}>
            You have not created any abstracts yet.
          </p>
        ) : (
          <ul className={styles.abstractList}>
            {abstracts.map((abstract) => {
              const status = normalizeStatus(abstract.status);
              const title = abstract.title || "Untitled abstract";
              // Drafts open straight in the editor.
              const href =
                abstract.status === "draft"
                  ? `/abstracts/${abstract._id}/edit`
                  : `/abstracts/${abstract._id}`;
              return (
                <li key={abstract._id} className={styles.abstractItem}>
                  <div className={styles.content}>
                    <div className={styles.itemMeta}>
                      <StatusBadge status={abstract.status} />
                      {status === "accepted" ? (
                        <span className={styles.category}>
                          {getCategoryLabel(abstract.category)}
                        </span>
                      ) : status === "revision_requested" ? (
                        <span className={styles.code}>Unlocked for revision</span>
                      ) : status === "submitted" || status === "resubmitted" ? (
                        <span className={styles.code}>Locked for review</span>
                      ) : null}
                    </div>
                    <h3>{title}</h3>
                  </div>
                  <Link
                    href={href}
                    className={styles.chevron}
                    aria-label={`Open ${title}`}
                  >
                    <i className="bx bx-chevron-right" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
