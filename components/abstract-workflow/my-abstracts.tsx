"use client";

import StatusBadge from "./status-badge";
import styles from "./my-abstracts.module.scss";
import workflow from "./workflow.module.scss";
import Button from "@/components/form/button";
import LoadingScreen from "@/components/layout/loading-screen";
import { api } from "@/convex/_generated/api";
import { formatIctDate, normalizeStatus } from "@/lib/abstractWorkflow";
import { ABSTRACT_WORD_LIMIT } from "@/lib/richText";
import { FunctionReturnType } from "convex/server";
import Link from "next/link";
import profile from "@/app/profile/profile.module.scss";

export type MyAbstractSummary = FunctionReturnType<typeof api.abstracts.listMine>[number];
type Summary = MyAbstractSummary;

function Title({ abstract, as: Tag = "h3" }: { abstract: Summary; as?: "h3" }) {
  return abstract.title ? (
    <Tag>{abstract.title}</Tag>
  ) : (
    <Tag className={styles.untitled}>Untitled abstract</Tag>
  );
}

/** Accepted abstracts show their format in the badge, e.g. "Accepted · Oral". */
function DecisionBadge({ abstract }: { abstract: Summary }) {
  if (normalizeStatus(abstract.status) === "accepted" && abstract.category) {
    return (
      <span className={`${workflow.badge} ${workflow.green}`}>
        Accepted · {abstract.category === "oral" ? "Oral" : "Poster"}
      </span>
    );
  }
  return <StatusBadge status={abstract.status} />;
}

function Group({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.group} aria-labelledby={id}>
      <h2 id={id}>
        {title} <span className={styles.count}>{count}</span>
      </h2>
      {children}
    </section>
  );
}

/** The author's abstracts, grouped by what they need to do next. */
export default function MyAbstracts({
  abstracts,
}: {
  abstracts: ReadonlyArray<Summary> | undefined;
}) {
  const attention = (abstracts ?? []).filter((item) => {
    const status = normalizeStatus(item.status);
    return status === "revision_requested" || status === "draft";
  });
  // Revisions first: the committee is waiting on them.
  attention.sort(
    (a, b) =>
      Number(normalizeStatus(b.status) === "revision_requested") -
      Number(normalizeStatus(a.status) === "revision_requested"),
  );
  const inReview = (abstracts ?? []).filter((item) => {
    const status = normalizeStatus(item.status);
    return status === "submitted" || status === "resubmitted";
  });
  const decided = (abstracts ?? []).filter((item) => {
    const status = normalizeStatus(item.status);
    return status === "accepted" || status === "rejected" || status === "withdrawn";
  });

  return (
    <div className={styles.page}>
      <div className={profile.pageHeader}>
        <div>
          <h1>My abstracts</h1>
          <p>Drafts, submissions and review decisions for your abstracts.</p>
        </div>
        <Link href="/abstracts/submit">
          <Button className="primary" type="button">
            <i className="bx bx-plus" aria-hidden="true" />
            New abstract
          </Button>
        </Link>
      </div>

      {abstracts === undefined ? (
        <LoadingScreen variant="inline" what="your abstracts" />
      ) : abstracts.length === 0 ? (
        <p className={styles.empty}>
          You haven&apos;t started an abstract yet. Choose New abstract to begin.
        </p>
      ) : (
        <>
          {attention.length > 0 ? (
            <Group id="needs-attention" title="Needs your attention" count={attention.length}>
              <ul className={styles.cards}>
                {attention.map((abstract) => {
                  const revision = normalizeStatus(abstract.status) === "revision_requested";
                  return (
                    <li key={abstract._id}>
                      <Link href={`/abstracts/${abstract._id}/edit`} className={styles.card}>
                        <div className={styles.cardMain}>
                          <div className={styles.cardText}>
                            <div className={styles.meta}>
                              <StatusBadge status={abstract.status} />
                              {revision ? (
                                <>
                                  <span>ID {abstract.code}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    Sent back {formatIctDate(abstract.revisionRequestedAt)}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span>Last edited {formatIctDate(abstract.updatedAt)}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {abstract.wordCount} / {ABSTRACT_WORD_LIMIT} words
                                  </span>
                                </>
                              )}
                            </div>
                            <Title abstract={abstract} />
                          </div>
                          <span className={styles.cardAction}>
                            {revision ? "Edit and resubmit" : "Continue"}
                          </span>
                        </div>
                        {revision && (abstract.revisionNote || abstract.submitterFeedback) ? (
                          <div className={styles.feedback}>
                            <p>
                              <strong>Committee feedback:</strong>{" "}
                              {abstract.revisionNote ?? abstract.submitterFeedback}
                            </p>
                          </div>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Group>
          ) : null}

          {inReview.length > 0 ? (
            <Group id="in-review" title="In review" count={inReview.length}>
              <ul className={styles.list}>
                {inReview.map((abstract) => (
                  <li key={abstract._id}>
                    <Link href={`/abstracts/${abstract._id}`} className={styles.row}>
                      <div className={styles.rowText}>
                        <Title abstract={abstract} />
                        <span className={styles.meta}>
                          ID {abstract.code} · Submitted {formatIctDate(abstract.submittedAt)} ·
                          Locked while the committee reviews it
                        </span>
                      </div>
                      <StatusBadge status={abstract.status} />
                      <i className="bx bx-chevron-right" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Group>
          ) : null}

          {decided.length > 0 ? (
            <Group id="decided" title="Decided" count={decided.length}>
              <ul className={styles.list}>
                {decided.map((abstract) => {
                  const withdrawn = normalizeStatus(abstract.status) === "withdrawn";
                  return (
                    <li key={abstract._id}>
                      <Link href={`/abstracts/${abstract._id}`} className={styles.row}>
                        <div className={styles.rowText}>
                          <Title abstract={abstract} />
                          <span className={styles.meta}>
                            ID {abstract.code} · Submitted {formatIctDate(abstract.submittedAt)} ·{" "}
                            {withdrawn
                              ? `Withdrawn ${formatIctDate(abstract.withdrawnAt)}`
                              : `Decided ${formatIctDate(abstract.reviewedAt)}`}
                          </span>
                        </div>
                        <DecisionBadge abstract={abstract} />
                        <i className="bx bx-chevron-right" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Group>
          ) : null}
        </>
      )}
    </div>
  );
}
