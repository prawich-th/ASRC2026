import { v } from "convex/values";
import {
  anchorText,
  bodyOps,
  MAX_COMMENT_LENGTH,
  MAX_COMMENT_QUOTE_LENGTH,
  MAX_COMMENTS_PER_ABSTRACT,
} from "../lib/abstractComments";
import { isUnderReview } from "../lib/abstractWorkflow";
import { submitterDisplayName } from "../lib/authorRoles";
import { Doc, Id } from "./_generated/dataModel";
import { mutation, MutationCtx, query } from "./_generated/server";
import { commentsFor, commentVisibilityValidator } from "./lib/abstractComment";
import { getCurrentUserOrNull, requireRole } from "./lib/auth";

function cleanText(value: string): string {
  const text = value.replace(/\r\n/g, "\n").trim();
  if (!text) throw new Error("Write a comment first");
  if (text.length > MAX_COMMENT_LENGTH) {
    throw new Error(`Comments must be at most ${MAX_COMMENT_LENGTH} characters`);
  }
  return text;
}

/** The caller's own comment, still editable: unsent and under review. */
async function editableComment(
  ctx: MutationCtx,
  commentId: Id<"abstractComments">,
): Promise<Doc<"abstractComments">> {
  const reviewer = await requireRole(ctx, ["academic_staff"]);
  const comment = await ctx.db.get("abstractComments", commentId);
  if (!comment) throw new Error("Comment not found");
  if (comment.authorId !== reviewer._id) {
    throw new Error("You can only change your own comments");
  }
  if (comment.sentAt !== undefined) {
    throw new Error("This comment has been sent to the author and can't be changed");
  }
  const abstract = await ctx.db.get("abstracts", comment.abstractId);
  if (!abstract || !isUnderReview(abstract.status)) {
    throw new Error("This abstract is not under review, so its comments are read-only");
  }
  return comment;
}

const reviewCommentValidator = v.object({
  _id: v.id("abstractComments"),
  _creationTime: v.number(),
  visibility: commentVisibilityValidator,
  start: v.number(),
  end: v.number(),
  quote: v.string(),
  version: v.optional(v.number()),
  text: v.string(),
  updatedAt: v.number(),
  sentAt: v.optional(v.number()),
  authorName: v.string(),
  mine: v.boolean(),
});

/** Every comment on an abstract, for the committee. */
export const listForReview = query({
  args: { abstractId: v.id("abstracts") },
  returns: v.array(reviewCommentValidator),
  handler: async (ctx, args) => {
    const me = await requireRole(ctx, ["academic_staff"]);
    const comments = await commentsFor(ctx, args.abstractId);
    const names = new Map<Id<"users">, string>();
    for (const comment of comments) {
      if (!names.has(comment.authorId)) {
        const author = await ctx.db.get("users", comment.authorId);
        names.set(
          comment.authorId,
          author ? submitterDisplayName(author) || author.name || "Committee" : "Committee",
        );
      }
    }
    return comments.map((comment) => ({
      _id: comment._id,
      _creationTime: comment._creationTime,
      visibility: comment.visibility,
      start: comment.start,
      end: comment.end,
      quote: comment.quote,
      version: comment.version,
      text: comment.text,
      updatedAt: comment.updatedAt,
      sentAt: comment.sentAt,
      authorName: names.get(comment.authorId)!,
      mine: comment.authorId === me._id,
    }));
  },
});

/** Feedback comments sent with a decision, for the abstract's owner. */
export const listForAuthor = query({
  args: { abstractId: v.id("abstracts") },
  returns: v.array(
    v.object({
      _id: v.id("abstractComments"),
      start: v.number(),
      end: v.number(),
      quote: v.string(),
      version: v.optional(v.number()),
      text: v.string(),
      sentAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrNull(ctx);
    const abstract = await ctx.db.get("abstracts", args.abstractId);
    if (!user || !abstract || abstract.ownerId !== user._id) return [];
    const comments = await commentsFor(ctx, args.abstractId);
    return comments.flatMap((comment) =>
      comment.visibility === "feedback" && comment.sentAt !== undefined
        ? [
            {
              _id: comment._id,
              start: comment.start,
              end: comment.end,
              quote: comment.quote,
              version: comment.version,
              text: comment.text,
              sentAt: comment.sentAt,
            },
          ]
        : [],
    );
  },
});

/** Comments on a highlighted passage of an abstract under review. */
export const create = mutation({
  args: {
    abstractId: v.id("abstracts"),
    start: v.number(),
    end: v.number(),
    quote: v.string(),
    text: v.string(),
    visibility: commentVisibilityValidator,
  },
  returns: v.id("abstractComments"),
  handler: async (ctx, args) => {
    const reviewer = await requireRole(ctx, ["academic_staff"]);
    const abstract = await ctx.db.get("abstracts", args.abstractId);
    if (!abstract) throw new Error("Abstract not found");
    if (!isUnderReview(abstract.status)) {
      throw new Error("This abstract is not under review, so it can't take comments");
    }
    const { start, end, quote } = args;
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end <= start ||
      quote.length > MAX_COMMENT_QUOTE_LENGTH ||
      !quote.trim() ||
      anchorText(bodyOps(abstract)).slice(start, end) !== quote
    ) {
      throw new Error("Select some of the abstract text to comment on");
    }
    const existing = await commentsFor(ctx, abstract._id);
    if (existing.length >= MAX_COMMENTS_PER_ABSTRACT) {
      throw new Error(`An abstract can have at most ${MAX_COMMENTS_PER_ABSTRACT} comments`);
    }
    return await ctx.db.insert("abstractComments", {
      abstractId: abstract._id,
      authorId: reviewer._id,
      visibility: args.visibility,
      start,
      end,
      quote,
      version: abstract.currentVersion,
      text: cleanText(args.text),
      updatedAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: {
    commentId: v.id("abstractComments"),
    text: v.optional(v.string()),
    visibility: v.optional(commentVisibilityValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const comment = await editableComment(ctx, args.commentId);
    await ctx.db.patch("abstractComments", comment._id, {
      ...(args.text !== undefined ? { text: cleanText(args.text) } : {}),
      ...(args.visibility !== undefined ? { visibility: args.visibility } : {}),
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const remove = mutation({
  args: { commentId: v.id("abstractComments") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const comment = await editableComment(ctx, args.commentId);
    await ctx.db.delete("abstractComments", comment._id);
    return null;
  },
});
