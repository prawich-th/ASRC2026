"use client";

import { formatResearchCategory } from "@/lib/abstractForm";
import AbstractPreview from "@/components/abstract-editor/abstract-preview";
import StatusBadge from "@/components/abstract-workflow/status-badge";
import TextDialog from "@/components/abstract-workflow/text-dialog";
import Button from "@/components/form/button";
import FilePreviewDrawer, { PreviewFile } from "./file-preview-drawer";
import LoadingScreen from "@/components/layout/loading-screen";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { getCategoryLabel } from "@/lib/abstractDisplay";
import {
  formatIct,
  isUnderReview,
  MAX_REVISION_NOTE_LENGTH,
} from "@/lib/abstractWorkflow";
import { presentingNames, submitterDisplayName } from "@/lib/authorRoles";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import AbstractWorkflowPanel from "./abstract-workflow-panel";
import styles from "./admin.module.scss";

type Decision = "accepted" | "rejected";
type AbstractCategory = "oral" | "poster";

export default function AbstractReviewPanel({
  abstractId,
  onDecided,
  showWorkflow = false,
}: {
  abstractId: Id<"abstracts">;
  onDecided?: (abstractId: Id<"abstracts">) => void;
  /** The abstract's admin page adds requests, corrections, versions and the audit log. */
  showWorkflow?: boolean;
}) {
  const detail = useQuery(api.abstracts.getForReview, { abstractId });
  const saveReview = useMutation(api.abstracts.saveReview);
  const requestRevision = useMutation(api.abstractWorkflow.requestRevision);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [privateNotesDraft, setPrivateNotes] = useState<string | null>(null);
  const [feedbackDraft, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
  const [selectedCategoryDraft, setSelectedCategory] = useState<
    AbstractCategory | "" | null
  >(null);

  async function save(decision?: Decision) {
    if (!detail) {
      return;
    }
    const privateNotes =
      privateNotesDraft ?? detail.abstract.privateNotes ?? "";
    const submitterFeedback =
      feedbackDraft ?? detail.abstract.submitterFeedback ?? "";
    const selectedCategory =
      selectedCategoryDraft ?? detail.abstract.category ?? "";

    if (decision === "accepted" && !selectedCategory) {
      setMessage(
        "Select an oral or poster presentation format before accepting.",
      );
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      await saveReview({
        abstractId,
        privateNotes,
        submitterFeedback,
        decision,
        category:
          decision === "accepted" ? selectedCategory || undefined : undefined,
      });
      if (decision) {
        onDecided?.(abstractId);
        setMessage("Review decision saved.");
      } else {
        setMessage("Review notes saved.");
      }
    } catch (caught) {
      setMessage(
        caught instanceof Error ? caught.message : "Could not save review.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (detail === undefined) {
    return <LoadingScreen variant="inline" what="abstract" />;
  }
  if (detail === null) {
    return (
      <div className={styles.reviewState}>
        This abstract could not be found or is not available to review.
      </div>
    );
  }

  const privateNotes = privateNotesDraft ?? detail.abstract.privateNotes ?? "";
  const submitterFeedback =
    feedbackDraft ?? detail.abstract.submitterFeedback ?? "";
  const selectedCategory =
    selectedCategoryDraft ?? detail.abstract.category ?? "";
  const canDecide = isUnderReview(detail.abstract.status);
  const owner = detail.owner;
  const presenters = presentingNames(detail.abstract.authorList ?? []);

  return (
    <div className={styles.reviewContent}>
      <section className={`${styles.card} ${styles.stack}`}>
        <div className={styles.header}>
          <div>
            <div className={styles.actions}>
              <StatusBadge status={detail.abstract.status} />
              <span className={styles.badge}>
                {detail.abstract.currentVersion
                  ? `Version ${detail.abstract.currentVersion}`
                  : "Version 1 (pre-versioning)"}
              </span>
            </div>
            <h1>{detail.abstract.title}</h1>
            <p>{detail.abstract.code}</p>
          </div>
        </div>
        <dl className={styles.meta}>
          <div>
            <dt>Corresponding author (submitter)</dt>
            <dd>
              {[submitterDisplayName(owner) || "Unknown", owner.email]
                .filter(Boolean)
                .join(", ")}
            </dd>
          </div>
          <div>
            <dt>Presenting author{presenters.length === 1 ? "" : "(s)"}</dt>
            <dd>
              {presenters.length > 0 ? (
                presenters.join(", ")
              ) : (
                <span className={styles.notSpecified}>None selected</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Submitted</dt>
            <dd>{formatIct(detail.abstract.submittedAt)}</dd>
          </div>
          <div>
            <dt>Research category</dt>
            <dd>
              {formatResearchCategory(
                detail.abstract.researchCategory,
                detail.abstract.researchCategoryOther,
              ) ?? (
                <span className={styles.notSpecified}>Not specified</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Category</dt>
            <dd>{getCategoryLabel(detail.abstract.category)}</dd>
          </div>
        </dl>
        <AbstractPreview
          submitter={owner}
          abstract={detail.abstract}
          affiliations={detail.affiliations}
          showWordCount
        />
      </section>

      {detail.files.length > 0 ? (
        <section className={`${styles.card} ${styles.stack}`}>
          <h2>Supporting material</h2>
          <ul className={styles.fileList}>
            {detail.files.map((file) => (
              <li key={file._id}>
                <span>
                  {file.kind === "supplementary" ? "Supplementary" : "Paper"}
                  {" · "}
                  {file.fileName}
                </span>
                {file.url ? (
                  <button
                    className={styles.filePreviewButton}
                    type="button"
                    onClick={() => setPreviewFile(file)}
                  >
                    Preview
                  </button>
                ) : (
                  <span>Unavailable</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={`${styles.card} ${styles.stack}`}>
        <h2>Review decision</h2>
        <label>
          Private academic staff notes
          <textarea
            className={styles.textArea}
            value={privateNotes}
            onChange={(event) => setPrivateNotes(event.target.value)}
          />
        </label>
        <label>
          Feedback visible to the submitter
          <textarea
            className={styles.textArea}
            value={submitterFeedback}
            onChange={(event) => setFeedback(event.target.value)}
          />
        </label>
        {canDecide ? (
          <label>
            Presentation format (required to accept)
            <select
              className={styles.select}
              value={selectedCategory}
              onChange={(event) =>
                setSelectedCategory(event.target.value as AbstractCategory | "")
              }
            >
              <option value="">Select a category</option>
              <option value="oral">Oral presentation</option>
              <option value="poster">Poster presentation</option>
            </select>
          </label>
        ) : null}
        {message ? (
          <p
            className={
              message.startsWith("Review") ? styles.success : styles.error
            }
          >
            {message}
          </p>
        ) : null}
        <div className={styles.reviewActions}>
          <Button
            className="action"
            disabled={saving}
            type="button"
            onClick={() => void save()}
          >
            Save notes
          </Button>
          {canDecide ? (
            <>
              <Button
                className="secondary"
                disabled={saving}
                type="button"
                onClick={() => setRevisionOpen(true)}
              >
                Request revision
              </Button>
              <Button
                className="destructive"
                disabled={saving}
                type="button"
                onClick={() => void save("rejected")}
              >
                Reject
              </Button>
              <Button
                className="green"
                disabled={saving}
                type="button"
                onClick={() => void save("accepted")}
              >
                Accept
              </Button>
            </>
          ) : null}
        </div>
      </section>
      {showWorkflow ? <AbstractWorkflowPanel detail={detail} /> : null}
      <FilePreviewDrawer
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
      {revisionOpen ? (
        <TextDialog
          title="Request a revision?"
          description="The abstract will be unlocked so the author can edit and resubmit it, even after the submission deadline. They'll get your note by email."
          label="Note to the author"
          required
          admin
          maxLength={MAX_REVISION_NOTE_LENGTH}
          confirmLabel="Request revision"
          onClose={() => setRevisionOpen(false)}
          onConfirm={async (note) => {
            await requestRevision({ abstractId, note });
            setRevisionOpen(false);
            onDecided?.(abstractId);
            setMessage("Review decision saved. Revision requested.");
          }}
        />
      ) : null}
    </div>
  );
}
