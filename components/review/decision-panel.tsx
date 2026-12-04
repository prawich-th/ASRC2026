"use client";

import ConfirmDialog from "@/components/abstract-workflow/confirm-dialog";
import Button from "@/components/form/button";
import { api } from "@/convex/_generated/api";
import { getAbstractStatusLabel, getCategoryLabel } from "@/lib/abstractDisplay";
import { formatIct, isUnderReview } from "@/lib/abstractWorkflow";
import { submitterDisplayName } from "@/lib/authorRoles";
import { errorMessage } from "@/lib/errorMessage";
import {
  MAX_CRITERION_SCORE,
  MAX_REVIEW_TEXT_LENGTH,
  REVIEW_CRITERIA,
  ReviewCriterion,
  ReviewDecision,
  reviewChecks,
  ReviewScores,
  scoreTotal,
} from "@/lib/review";
import { useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReviewDetail } from "./review-header";
import styles from "./review.module.scss";

type Format = "oral" | "poster";
type Draft = {
  scores?: ReviewScores;
  privateNotes?: string;
  feedback?: string;
  format?: Format | null;
};
type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: number }
  | { kind: "error"; message: string };

const AUTOSAVE_DELAY_MS = 800;
const SCORES = Array.from({ length: MAX_CRITERION_SCORE }, (_, index) => index + 1);

function formatTime(value: number) {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(value);
}

/**
 * The reviewer's side panel: checks, scores, comments and format, autosaved
 * as a draft, then a confirmed decision. Read-only once the abstract has left
 * review. Mount with `key={abstractId}` so each abstract starts fresh.
 */
export default function DecisionPanel({
  detail,
  onDecided,
}: {
  detail: ReviewDetail;
  onDecided?: (decision: ReviewDecision) => void;
}) {
  const abstract = detail.abstract;
  const saveDraft = useMutation(api.reviews.saveDraft);
  const decide = useMutation(api.reviews.decide);
  const editable = isUnderReview(abstract.status);

  const [scores, setScores] = useState<ReviewScores>(() => {
    const stored = abstract.reviewScores ?? {};
    return Object.fromEntries(
      Object.entries(stored).filter(([, value]) => value !== undefined),
    ) as ReviewScores;
  });
  const [feedback, setFeedback] = useState(abstract.reviewFeedback ?? "");
  const [privateNotes, setPrivateNotes] = useState(abstract.privateNotes ?? "");
  const [format, setFormat] = useState<Format | null>(abstract.reviewFormat ?? null);
  const [commentTab, setCommentTab] = useState<"feedback" | "private">("feedback");
  const [saveState, setSaveState] = useState<SaveState>(() =>
    abstract.reviewUpdatedAt
      ? { kind: "saved", at: abstract.reviewUpdatedAt }
      : { kind: "idle" },
  );
  const [confirming, setConfirming] = useState<ReviewDecision | null>(null);

  const pending = useRef<Draft>({});
  const timer = useRef<number | undefined>(undefined);
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));

  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current);
    const fields = pending.current;
    pending.current = {};
    if (Object.keys(fields).length === 0) return chain.current;
    chain.current = chain.current.then(async () => {
      setSaveState({ kind: "saving" });
      try {
        const at = await saveDraft({ abstractId: abstract._id, ...fields });
        setSaveState({ kind: "saved", at });
        return true;
      } catch (caught) {
        // Keep the unsent fields so Retry (or the next change) sends them.
        pending.current = { ...fields, ...pending.current };
        setSaveState({ kind: "error", message: errorMessage(caught, "Not saved") });
        return false;
      }
    });
    return chain.current;
  }, [abstract._id, saveDraft]);

  function queueSave(fields: Draft, immediate: boolean) {
    pending.current = { ...pending.current, ...fields };
    window.clearTimeout(timer.current);
    if (immediate) {
      void flush();
    } else {
      timer.current = window.setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
    }
  }

  // Send anything still waiting when the reviewer moves to another abstract.
  useEffect(() => () => void flush(), [flush]);

  function setScore(criterion: ReviewCriterion, value: number) {
    const next = { ...scores };
    if (next[criterion] === value) delete next[criterion];
    else next[criterion] = value;
    setScores(next);
    queueSave({ scores: next }, true);
  }

  function chooseFormat(value: Format) {
    const next = format === value ? null : value;
    setFormat(next);
    queueSave({ format: next }, true);
  }

  const total = scoreTotal(scores);
  const checks = reviewChecks({
    title: abstract.title,
    researchCategory: abstract.researchCategory,
    researchCategoryOther: abstract.researchCategoryOther,
    authorList: abstract.authorList ?? [],
    advisor: abstract.advisor ?? "",
    advisorAffiliationId: abstract.advisorAffiliationId,
    bodyText: abstract.body,
    keywords: abstract.keywords,
    affiliationDeclared: abstract.affiliationDeclared,
  });
  const comments = useQuery(api.abstractComments.listForReview, {
    abstractId: abstract._id,
  });
  const feedbackComments = (comments ?? []).filter(
    (comment) => comment.visibility === "feedback" && comment.sentAt === undefined,
  ).length;
  // Feedback comments on highlighted text count as feedback to the author.
  const hasFeedback = feedback.trim().length > 0 || feedbackComments > 0;
  const commentsNote =
    feedbackComments === 0
      ? ""
      : ` ${feedbackComments === 1 ? "Your feedback comment goes" : `Your ${feedbackComments} feedback comments go`} with it.`;
  const authorName = submitterDisplayName(detail.owner) || "the corresponding author";
  const formatWords = format === "oral" ? "an oral presentation" : "a poster presentation";

  const confirmCopy: Record<
    ReviewDecision,
    { title: string; body: string; label: string; tone: "green" | "destructive" }
  > = {
    accepted: {
      title: `Accept as ${formatWords}?`,
      body: `The decision and any feedback will be emailed to the corresponding author, ${authorName}, and shown on My abstracts.${commentsNote}`,
      label: "Accept",
      tone: "green",
    },
    sent_back: {
      title: "Send back for edits?",
      body: `The abstract unlocks for the author to revise and resubmit. Your feedback is sent to ${authorName}.${commentsNote}`,
      label: "Send back",
      tone: "green",
    },
    rejected: {
      title: "Reject this abstract?",
      body: `The rejection and your feedback will be emailed to ${authorName}.${commentsNote}`,
      label: "Reject abstract",
      tone: "destructive",
    },
  };

  return (
    <aside className={`${styles.panel} ${styles.decision}`} aria-label="Review decision">
      <div className={styles.decisionHead}>
        <h2>Your review</h2>
        {editable ? (
          <span
            className={`${styles.saveState} ${
              saveState.kind === "error" ? styles.saveError : ""
            }`}
            aria-live="polite"
          >
            {saveState.kind === "saved" ? (
              <>
                <i className="bx bx-check" aria-hidden="true" />
                Saved {formatTime(saveState.at)}
              </>
            ) : saveState.kind === "saving" ? (
              "Saving…"
            ) : saveState.kind === "error" ? (
              <>
                <span title={saveState.message}>Not saved —</span>
                <button type="button" onClick={() => void flush()}>
                  retry
                </button>
              </>
            ) : null}
          </span>
        ) : null}
      </div>

      <div className={styles.decisionBody}>
        {privateNotes.trim() && commentTab !== "private" ? (
          <section>
            <div className={styles.noteBanner}>
              <div className={styles.noteHead}>
                <i className="bx bx-lock" aria-hidden="true" />
                <span className={styles.label}>Private note</span>
                {editable ? (
                  <button type="button" onClick={() => setCommentTab("private")}>
                    Edit
                  </button>
                ) : null}
              </div>
              <p>{privateNotes}</p>
            </div>
          </section>
        ) : null}

        <section aria-label="Checks">
          {checks.failures.length === 0 ? (
            <p className={styles.check} title={checks.summary}>
              <i className="bx bx-check-circle" aria-hidden="true" />
              Word limit, keywords, sections, declaration
            </p>
          ) : (
            checks.failures.map((failure) => (
              <p key={failure} className={`${styles.check} ${styles.warn}`} title={checks.summary}>
                <i className="bx bx-alert-triangle" aria-hidden="true" />
                {failure}
              </p>
            ))
          )}
        </section>

        <section aria-labelledby="score-label">
          <div className={styles.row}>
            <span id="score-label" className={styles.label}>
              Score
            </span>
            <strong className={styles.tabular}>
              {total === null ? "–" : `${total} / ${REVIEW_CRITERIA.length * MAX_CRITERION_SCORE}`}
            </strong>
          </div>
          {REVIEW_CRITERIA.map((criterion) => (
            <div key={criterion.key} className={styles.scoreRow}>
              <span>{criterion.label}</span>
              <div className={styles.scoreButtons}>
                {SCORES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={!editable}
                    aria-pressed={scores[criterion.key] === value}
                    aria-label={`${criterion.label}: ${value} of ${MAX_CRITERION_SCORE}`}
                    onClick={() => setScore(criterion.key, value)}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section>
          <div className={styles.segmented} role="tablist" aria-label="Comments">
            <button
              type="button"
              role="tab"
              id="tab-feedback"
              aria-selected={commentTab === "feedback"}
              aria-controls="review-comment"
              onClick={() => setCommentTab("feedback")}
            >
              Feedback to author
            </button>
            <button
              type="button"
              role="tab"
              id="tab-private"
              aria-selected={commentTab === "private"}
              aria-controls="review-comment"
              onClick={() => setCommentTab("private")}
            >
              Private notes
            </button>
          </div>
          <textarea
            id="review-comment"
            role="tabpanel"
            aria-labelledby={commentTab === "feedback" ? "tab-feedback" : "tab-private"}
            className={styles.textarea}
            rows={3}
            maxLength={MAX_REVIEW_TEXT_LENGTH}
            disabled={!editable}
            placeholder={
              commentTab === "feedback"
                ? "Sent to the author with the decision. To send back or reject, write feedback here or as a feedback comment on the text."
                : "Only the academic committee sees these."
            }
            value={commentTab === "feedback" ? feedback : privateNotes}
            onChange={(event) => {
              const value = event.target.value;
              if (commentTab === "feedback") {
                setFeedback(value);
                queueSave({ feedback: value }, false);
              } else {
                setPrivateNotes(value);
                queueSave({ privateNotes: value }, false);
              }
            }}
            onBlur={() => void flush()}
          />
        </section>

        <section className={styles.formatRow}>
          <div className={styles.row}>
            <span id="format-label" className={styles.label}>
              Format
            </span>
            <div className={styles.segmented} role="radiogroup" aria-labelledby="format-label">
              {(["oral", "poster"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={format === value}
                  disabled={!editable}
                  onClick={() => chooseFormat(value)}
                >
                  {value === "oral" ? "Oral" : "Poster"}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className={styles.decisionFoot}>
        {editable ? (
          <>
            <Button
              type="button"
              className="green"
              disabled={!format}
              title={format ? undefined : "Choose oral or poster first"}
              onClick={() => setConfirming("accepted")}
            >
              {format
                ? `Accept as ${format === "oral" ? "oral" : "poster"}`
                : "Choose a format to accept"}
            </Button>
            <div className={styles.secondaryActions}>
              <Button
                type="button"
                className="secondary"
                disabled={!hasFeedback}
                title={hasFeedback ? undefined : "Write feedback to the author, or a feedback comment, first"}
                onClick={() => setConfirming("sent_back")}
              >
                Send back for edits
              </Button>
              <Button
                type="button"
                className={`secondary ${styles.rejectText}`}
                disabled={!hasFeedback}
                title={hasFeedback ? undefined : "Write feedback to the author, or a feedback comment, first"}
                onClick={() => setConfirming("rejected")}
              >
                Reject
              </Button>
            </div>
          </>
        ) : (
          <p className={styles.decided}>
            {getAbstractStatusLabel(abstract.status)}
            {abstract.status === "accepted" ? ` · ${getCategoryLabel(abstract.category)}` : ""}
            {abstract.reviewedAt ? ` · decided ${formatIct(abstract.reviewedAt)}` : ""}.
            The review is read-only.
          </p>
        )}
      </div>

      {confirming ? (
        <ConfirmDialog
          title={confirmCopy[confirming].title}
          body={confirmCopy[confirming].body}
          confirmLabel={confirmCopy[confirming].label}
          tone={confirmCopy[confirming].tone}
          onClose={() => setConfirming(null)}
          onConfirm={async () => {
            // The decision uses the saved draft, so send any pending edits first.
            if (!(await flush())) {
              throw new Error("Your latest changes aren't saved yet. Retry, then decide.");
            }
            const decision = confirming;
            await decide({ abstractId: abstract._id, decision });
            setConfirming(null);
            onDecided?.(decision);
          }}
        />
      ) : null}
    </aside>
  );
}
