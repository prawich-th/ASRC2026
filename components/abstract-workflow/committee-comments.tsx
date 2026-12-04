"use client";

import AbstractPreview from "@/components/abstract-editor/abstract-preview";
import { TextHighlight } from "@/components/abstract-editor/rich-text-view";
import CommentList, { focusHighlight, nextHighlight } from "@/components/review/comment-list";
import styles from "@/components/review/comments.module.scss";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { anchorText, bodyOps, resolveAnchor } from "@/lib/abstractComments";
import { formatIctDate } from "@/lib/abstractWorkflow";
import { useQuery } from "convex/react";
import { ComponentProps, useMemo, useState } from "react";

/**
 * The author's abstract with the committee's feedback comments highlighted,
 * then the comments listed. Comments appear once a decision is sent.
 */
export default function CommentedAbstractForAuthor({
  abstractId,
  ...preview
}: ComponentProps<typeof AbstractPreview> & {
  abstractId: Id<"abstracts">;
}) {
  const comments = useQuery(api.abstractComments.listForAuthor, { abstractId });
  const [active, setActive] = useState<string | null>(null);
  const text = useMemo(() => anchorText(bodyOps(preview.abstract)), [preview.abstract]);
  const placed = useMemo(
    () => (comments ?? []).map((comment) => ({ comment, at: resolveAnchor(text, comment) })),
    [comments, text],
  );
  const highlights: TextHighlight[] = placed.flatMap(({ comment, at }) =>
    at ? [{ id: comment._id, ...at, tone: "feedback" as const }] : [],
  );

  return (
    <>
      <AbstractPreview
        {...preview}
        highlights={highlights}
        activeHighlight={active}
        onHighlightClick={(ids) => {
          const id = nextHighlight(ids, active);
          setActive(id);
          focusHighlight(id, "comment");
        }}
      />
      {placed.length > 0 ? (
        <section className={styles.panel} aria-labelledby="committee-comments-heading">
          <div className={styles.panelHead}>
            <h2 id="committee-comments-heading" className={styles.label}>
              Committee comments
            </h2>
            <span className={styles.count}>{placed.length}</span>
          </div>
          <CommentList
            items={placed.map(({ comment, at }) => ({
              id: comment._id,
              quote: comment.quote,
              text: comment.text,
              placed: at !== null,
              start: at?.start ?? Number.POSITIVE_INFINITY,
              sentAt: comment.sentAt,
              version: comment.version,
            }))}
            active={active}
            onActivate={setActive}
            renderMeta={(item) => (
              <>
                <span>{formatIctDate(item.sentAt)}</span>
                {item.version !== undefined ? <span>On version {item.version}</span> : null}
              </>
            )}
          />
        </section>
      ) : null}
    </>
  );
}
