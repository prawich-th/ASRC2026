"use client";

import AbstractPreview from "@/components/abstract-editor/abstract-preview";
import { selectionOffsets, TextHighlight } from "@/components/abstract-editor/rich-text-view";
import ConfirmDialog from "@/components/abstract-workflow/confirm-dialog";
import Button from "@/components/form/button";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import {
  anchorText,
  bodyOps,
  CommentVisibility,
  MAX_COMMENT_LENGTH,
  MAX_COMMENT_QUOTE_LENGTH,
  resolveAnchor,
} from "@/lib/abstractComments";
import { isUnderReview } from "@/lib/abstractWorkflow";
import { errorMessage } from "@/lib/errorMessage";
import { useMutation, useQuery } from "convex/react";
import { FunctionReturnType } from "convex/server";
import { useEffect, useMemo, useRef, useState } from "react";
import CommentList, { focusHighlight, nextHighlight } from "./comment-list";
import styles from "./comments.module.scss";
import type { ReviewDetail } from "./review-header";

type ReviewComment = FunctionReturnType<typeof api.abstractComments.listForReview>[number];
type Selected = { start: number; end: number; quote: string; top: number; left: number };

const COMPOSER_WIDTH = 340;

/**
 * The abstract for reviewers, with highlight comments: select text in the
 * body to comment on it, privately or as feedback the author gets with the
 * decision. Mount with `key={abstractId}`.
 */
export default function CommentedAbstract({ detail }: { detail: ReviewDetail }) {
  const abstract = detail.abstract;
  const editable = isUnderReview(abstract.status);
  const comments = useQuery(api.abstractComments.listForReview, {
    abstractId: abstract._id,
  });
  const createComment = useMutation(api.abstractComments.create);

  const text = useMemo(() => anchorText(bodyOps(abstract)), [abstract]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [visibility, setVisibility] = useState<CommentVisibility>("private");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const placed = useMemo(
    () =>
      (comments ?? []).map((comment) => ({ comment, at: resolveAnchor(text, comment) })),
    [comments, text],
  );
  const highlights: TextHighlight[] = placed.flatMap(({ comment, at }) =>
    at ? [{ id: comment._id, ...at, tone: comment.visibility }] : [],
  );
  if (composing && selected) {
    highlights.push({ id: "pending", start: selected.start, end: selected.end, tone: "pending" });
  }

  // Offer the Comment button for a selection inside the body.
  useEffect(() => {
    if (!editable || composing) return;
    function read() {
      const body = bodyRef.current;
      const wrap = wrapRef.current;
      if (!body || !wrap) return;
      const found = selectionOffsets(body);
      if (!found) {
        setSelected(null);
        return;
      }
      // Leave out whitespace at either end of the selection.
      let { start, end } = found;
      while (start < end && /\s/.test(text[start])) start += 1;
      while (end > start && /\s/.test(text[end - 1])) end -= 1;
      if (end <= start || end - start > MAX_COMMENT_QUOTE_LENGTH) {
        setSelected(null);
        return;
      }
      const rect = found.range.getBoundingClientRect();
      const box = wrap.getBoundingClientRect();
      setSelected({
        start,
        end,
        quote: text.slice(start, end),
        top: rect.bottom - box.top + 8,
        left: Math.max(
          0,
          Math.min(rect.left - box.left, box.width - COMPOSER_WIDTH),
        ),
      });
    }
    function onSelectionChange() {
      if (window.getSelection()?.isCollapsed) setSelected(null);
    }
    document.addEventListener("mouseup", read);
    document.addEventListener("keyup", read);
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      document.removeEventListener("mouseup", read);
      document.removeEventListener("keyup", read);
      document.removeEventListener("selectionchange", onSelectionChange);
    };
  }, [editable, composing, text]);

  function closeComposer() {
    setComposing(false);
    setSelected(null);
    setDraft("");
    setError("");
  }

  async function submit() {
    if (!selected || !draft.trim()) return;
    setSaving(true);
    setError("");
    try {
      const id = await createComment({
        abstractId: abstract._id,
        start: selected.start,
        end: selected.end,
        quote: selected.quote,
        text: draft,
        visibility,
      });
      window.getSelection()?.removeAllRanges();
      closeComposer();
      setActive(id);
    } catch (caught) {
      setError(errorMessage(caught, "The comment wasn't saved. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className={styles.sheetWrap} ref={wrapRef}>
        <AbstractPreview
          submitter={detail.owner}
          abstract={abstract}
          affiliations={detail.affiliations}
          showWordCount
          highlights={highlights}
          activeHighlight={active}
          onHighlightClick={(ids) => {
            const id = nextHighlight(ids, active);
            setActive(id);
            focusHighlight(id, "comment");
          }}
          bodyRef={bodyRef}
        />

        {selected && !composing ? (
          <button
            type="button"
            className={styles.addButton}
            style={{ top: selected.top, left: selected.left }}
            // Keep the selection while the button is pressed.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setComposing(true)}
          >
            <i className="bx bx-message-plus" aria-hidden="true" />
            Comment
          </button>
        ) : null}

        {selected && composing ? (
          <form
            className={styles.composer}
            style={{ top: selected.top, left: selected.left, width: COMPOSER_WIDTH }}
            aria-label="New comment"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") closeComposer();
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                void submit();
              }
            }}
          >
            <VisibilityChoice value={visibility} onChange={setVisibility} />
            <textarea
              className={styles.textarea}
              aria-label="Comment"
              rows={3}
              autoFocus
              maxLength={MAX_COMMENT_LENGTH}
              placeholder={
                visibility === "feedback"
                  ? "The author sees this with the decision."
                  : "Only the academic committee sees this."
              }
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <div className={styles.composerActions}>
              <Button type="button" className="secondary sm" onClick={closeComposer}>
                Cancel
              </Button>
              <Button type="submit" className="green sm" disabled={saving || !draft.trim()}>
                {saving ? "Saving…" : "Comment"}
              </Button>
            </div>
          </form>
        ) : null}
      </div>

      <section className={styles.panel} aria-labelledby="comments-heading">
        <div className={styles.panelHead}>
          <h2 id="comments-heading" className={styles.label}>
            Comments
          </h2>
          {comments && comments.length > 0 ? (
            <span className={styles.count}>{comments.length}</span>
          ) : null}
        </div>
        {comments === undefined ? null : comments.length === 0 ? (
          <p className={styles.empty}>
            {editable
              ? "Select text in the abstract to comment on it. Feedback comments reach the author with your decision; private ones stay with the committee."
              : "No comments on this abstract."}
          </p>
        ) : (
          <CommentList
            items={placed.map(({ comment, at }) => ({
              id: comment._id,
              quote: comment.quote,
              text: comment.text,
              placed: at !== null,
              start: at?.start ?? Number.POSITIVE_INFINITY,
              comment,
            }))}
            active={active}
            onActivate={setActive}
            renderMeta={(item) => <ReviewMeta comment={item.comment} />}
            renderBody={(item) => (
              <EditableComment
                comment={item.comment}
                editable={editable && item.comment.mine && item.comment.sentAt === undefined}
              />
            )}
          />
        )}
      </section>
    </>
  );
}

function VisibilityChoice({
  value,
  onChange,
}: {
  value: CommentVisibility;
  onChange: (value: CommentVisibility) => void;
}) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label="Who sees this comment">
      {(["feedback", "private"] as const).map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
        >
          <i
            className={`bx ${option === "feedback" ? "bx-message-detail" : "bx-lock"}`}
            aria-hidden="true"
          />
          {option === "feedback" ? "Feedback to author" : "Private"}
        </button>
      ))}
    </div>
  );
}

function formatDate(value: number) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "Asia/Bangkok",
  }).format(value);
}

function ReviewMeta({ comment }: { comment: ReviewComment }) {
  return (
    <>
      <span className={styles.badge} data-tone={comment.visibility}>
        <i
          className={`bx ${comment.visibility === "feedback" ? "bx-message-detail" : "bx-lock"}`}
          aria-hidden="true"
        />
        {comment.visibility === "feedback" ? "Feedback" : "Private"}
      </span>
      <span>{comment.mine ? "You" : comment.authorName}</span>
      {comment.sentAt !== undefined ? (
        <span>Sent {formatDate(comment.sentAt)}</span>
      ) : comment.visibility === "feedback" ? (
        <span>Sent with the decision</span>
      ) : null}
      {comment.version !== undefined ? <span>v{comment.version}</span> : null}
    </>
  );
}

function EditableComment({
  comment,
  editable,
}: {
  comment: ReviewComment;
  editable: boolean;
}) {
  const updateComment = useMutation(api.abstractComments.update);
  const removeComment = useMutation(api.abstractComments.remove);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment.text);
  const [visibility, setVisibility] = useState<CommentVisibility>(comment.visibility);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const id = comment._id as Id<"abstractComments">;

  if (editing) {
    return (
      <form
        className={styles.editForm}
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          setError("");
          try {
            await updateComment({ commentId: id, text, visibility });
            setEditing(false);
          } catch (caught) {
            setError(errorMessage(caught, "The comment wasn't saved. Please try again."));
          } finally {
            setSaving(false);
          }
        }}
      >
        <VisibilityChoice value={visibility} onChange={setVisibility} />
        <textarea
          className={styles.textarea}
          aria-label="Comment"
          rows={3}
          autoFocus
          maxLength={MAX_COMMENT_LENGTH}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setEditing(false);
          }}
        />
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.composerActions}>
          <Button
            type="button"
            className="secondary sm"
            onClick={() => {
              setEditing(false);
              setText(comment.text);
              setVisibility(comment.visibility);
            }}
          >
            Cancel
          </Button>
          <Button type="submit" className="green sm" disabled={saving || !text.trim()}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <>
      <p className={styles.text}>{comment.text}</p>
      {editable ? (
        <div className={styles.itemActions}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Edit comment"
            title="Edit"
            onClick={() => {
              setText(comment.text);
              setVisibility(comment.visibility);
              setEditing(true);
            }}
          >
            <i className="bx bx-edit" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Delete comment"
            title="Delete"
            onClick={() => setDeleting(true)}
          >
            <i className="bx bx-trash" aria-hidden="true" />
          </button>
        </div>
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete this comment?"
          body="The highlight and its comment are removed for everyone on the committee."
          confirmLabel="Delete"
          tone="destructive"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await removeComment({ commentId: id });
            setDeleting(false);
          }}
        />
      ) : null}
    </>
  );
}
