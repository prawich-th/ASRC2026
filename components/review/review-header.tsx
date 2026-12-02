"use client";

import StatusBadge from "@/components/abstract-workflow/status-badge";
import { api } from "@/convex/_generated/api";
import { formatResearchCategory } from "@/lib/abstractForm";
import { getCategoryLabel } from "@/lib/abstractDisplay";
import { formatIctDate, normalizeStatus } from "@/lib/abstractWorkflow";
import { formatAffiliation } from "@/lib/affiliation";
import { submitterDisplayName } from "@/lib/authorRoles";
import { FunctionReturnType } from "convex/server";
import Link from "next/link";
import styles from "./review.module.scss";

export type ReviewDetail = NonNullable<
  FunctionReturnType<typeof api.abstracts.getForReview>
>;
type ReviewFile = ReviewDetail["files"][number];

function formatLabel(abstract: ReviewDetail["abstract"]): string {
  if (normalizeStatus(abstract.status) === "accepted") {
    return getCategoryLabel(abstract.category);
  }
  if (abstract.reviewFormat) {
    return `${abstract.reviewFormat === "oral" ? "Oral" : "Poster"} (not yet sent)`;
  }
  return "Not assigned";
}

/** The compact info panel above the abstract sheet. */
export default function ReviewHeader({
  detail,
  position,
  onPrevious,
  onNext,
  canViewUsers,
  onPreviewFile,
}: {
  detail: ReviewDetail;
  /** Place in the current queue tab, when browsing the queue. */
  position?: { index: number; total: number };
  onPrevious?: () => void;
  onNext?: () => void;
  canViewUsers: boolean;
  onPreviewFile: (file: ReviewFile) => void;
}) {
  const { abstract, owner } = detail;
  const affiliations = new Map(detail.affiliations.map((item) => [item._id, item]));
  const presenters = (abstract.authorList ?? []).filter(
    (author) => author.presenting && !author.facultyAdvisor,
  );
  const ownerName = submitterDisplayName(owner) || "Unknown";

  return (
    <section className={`${styles.panel} ${styles.header}`} aria-label="Abstract details">
      <div className={styles.headerTop}>
        <StatusBadge status={abstract.status} />
        <span className={styles.code}>ID {abstract.code}</span>
        {abstract.currentVersion ? (
          <span className={styles.code}>Version {abstract.currentVersion}</span>
        ) : null}
        {position ? (
          <div className={styles.stepper}>
            <span>
              {position.index + 1} of {position.total}
            </span>
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Previous abstract"
              disabled={position.total < 2}
              onClick={onPrevious}
            >
              <i className="bx bx-chevron-left" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Next abstract"
              disabled={position.total < 2}
              onClick={onNext}
            >
              <i className="bx bx-chevron-right" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      <dl className={styles.facts}>
        <div className={styles.factCorresponding}>
          <dt className={styles.label}>Corresponding author</dt>
          <dd>
            {canViewUsers ? (
              <Link href={`/admin/users/${owner._id}`}>{ownerName}</Link>
            ) : (
              ownerName
            )}
            {owner.email ? (
              <span className={styles.muted} title={owner.email}>
                {owner.email}
              </span>
            ) : null}
          </dd>
        </div>
        <div className={styles.factPresenting}>
          <dt className={styles.label}>
            Presenting author{presenters.length === 1 ? "" : "s"}
          </dt>
          <dd>
            {presenters.length === 0
              ? "None selected"
              : presenters.map((author, index) => {
                  const affiliation = author.affiliationId
                    ? affiliations.get(author.affiliationId)
                    : undefined;
                  return (
                    <span key={index} className={styles.presenter}>
                      {author.name}
                      {affiliation ? (
                        <span className={styles.muted}>{formatAffiliation(affiliation)}</span>
                      ) : null}
                    </span>
                  );
                })}
          </dd>
        </div>
        <div className={styles.factType}>
          <dt className={styles.label}>Type of study</dt>
          <dd>
            {formatResearchCategory(
              abstract.researchCategory,
              abstract.researchCategoryOther,
            ) ?? "Not specified"}
          </dd>
        </div>
        <div className={styles.factSubmitted}>
          <dt className={styles.label}>Submitted</dt>
          <dd>{formatIctDate(abstract.submittedAt)}</dd>
        </div>
        <div className={styles.factFormat}>
          <dt className={styles.label}>Format</dt>
          <dd>{formatLabel(abstract)}</dd>
        </div>
      </dl>

      {detail.files.length > 0 ? (
        <div className={styles.files}>
          <span className={styles.label}>Files</span>
          {detail.files.map((file) => (
            <button
              key={file._id}
              type="button"
              className={styles.fileChip}
              disabled={!file.url}
              title={file.fileName}
              onClick={() => onPreviewFile(file)}
            >
              <i className="bx bx-file" aria-hidden="true" />
              <span>{file.fileName}</span>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
