import { v } from "convex/values";
import { MAX_COMMENTS_PER_ABSTRACT } from "../../lib/abstractComments";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";

export const commentVisibilityValidator = v.union(
  v.literal("feedback"),
  v.literal("private"),
);

/**
 * A committee comment on a highlighted passage of an abstract's body.
 * `private` comments stay with the committee; `feedback` comments reach the
 * author once a decision is sent, which stamps `sentAt`.
 */
export const abstractCommentFields = {
  abstractId: v.id("abstracts"),
  authorId: v.id("users"),
  visibility: commentVisibilityValidator,
  /** Offsets into the body text (see lib/abstractComments.ts). */
  start: v.number(),
  end: v.number(),
  quote: v.string(),
  /** Abstract version the comment was made on. */
  version: v.optional(v.number()),
  text: v.string(),
  updatedAt: v.number(),
  sentAt: v.optional(v.number()),
};

export async function commentsFor(ctx: QueryCtx, abstractId: Id<"abstracts">) {
  return await ctx.db
    .query("abstractComments")
    .withIndex("by_abstractId", (q) => q.eq("abstractId", abstractId))
    .take(MAX_COMMENTS_PER_ABSTRACT);
}

/** Unsent feedback comments on the abstract; the decision counts them. */
export async function unsentFeedbackComments(
  ctx: QueryCtx,
  abstractId: Id<"abstracts">,
): Promise<Doc<"abstractComments">[]> {
  return (await commentsFor(ctx, abstractId)).filter(
    (comment) => comment.visibility === "feedback" && comment.sentAt === undefined,
  );
}

/** Shows the unsent feedback comments to the author; called by `decide`. */
export async function releaseFeedbackComments(
  ctx: MutationCtx,
  abstractId: Id<"abstracts">,
  at: number,
): Promise<number> {
  const comments = await unsentFeedbackComments(ctx, abstractId);
  for (const comment of comments) {
    await ctx.db.patch("abstractComments", comment._id, { sentAt: at });
  }
  return comments.length;
}
