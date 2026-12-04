import { v } from "convex/values";
import { isUnderReview } from "../lib/abstractWorkflow";
import { submitterDisplayName } from "../lib/authorRoles";
import {
  isValidScore,
  MAX_REVIEW_TEXT_LENGTH,
  REVIEW_CRITERIA,
} from "../lib/review";
import { Doc } from "./_generated/dataModel";
import { mutation, query, QueryCtx } from "./_generated/server";
import {
  abstractCategoryValidator,
  abstractResearchCategoryValidator,
  abstractStatusValidator,
  reviewScoresValidator,
} from "./lib/abstract";
import {
  abstractEmailBase,
  changeStatus,
  emailCorrespondingAuthor,
} from "./lib/abstractWorkflow";
import {
  releaseFeedbackComments,
  unsentFeedbackComments,
} from "./lib/abstractComment";
import { requireRole } from "./lib/auth";
import {
  abstractDecisionEmail,
  revisionRequestedEmail,
} from "./lib/emailTemplates";

const tabValidator = v.union(
  v.literal("pending"),
  v.literal("sent_back"),
  v.literal("decided"),
);

const TAB_STATUSES = {
  pending: ["submitted", "resubmitted"],
  sent_back: ["revision_requested"],
  // `selected` is the pre-migration name for `accepted`.
  decided: ["accepted", "selected", "rejected"],
} as const;

const QUEUE_LIMIT = 300;
const COUNT_LIMIT = 1000;

function cleanReviewText(value: string, what: string): string | undefined {
  const text = value.replace(/\r\n/g, "\n").trim();
  if (text.length > MAX_REVIEW_TEXT_LENGTH) {
    throw new Error(`${what} must be at most ${MAX_REVIEW_TEXT_LENGTH} characters`);
  }
  return text || undefined;
}

/**
 * Autosaves the draft review. Only the fields sent change; `format: null`
 * clears the format. Drafts are staff-only and editable while the abstract
 * is under review.
 */
export const saveDraft = mutation({
  args: {
    abstractId: v.id("abstracts"),
    scores: v.optional(reviewScoresValidator),
    privateNotes: v.optional(v.string()),
    feedback: v.optional(v.string()),
    format: v.optional(v.union(abstractCategoryValidator, v.null())),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    const reviewer = await requireRole(ctx, ["academic_staff"]);
    const abstract = await ctx.db.get("abstracts", args.abstractId);
    if (!abstract) throw new Error("Abstract not found");
    if (!isUnderReview(abstract.status)) {
      throw new Error("This abstract is not under review, so its review is read-only");
    }
    const patch: Partial<Doc<"abstracts">> = {};
    if (args.scores !== undefined) {
      for (const { key } of REVIEW_CRITERIA) {
        const score = args.scores[key];
        if (score !== undefined && !isValidScore(score)) {
          throw new Error("Scores must be whole numbers from 1 to 5");
        }
      }
      patch.reviewScores = args.scores;
    }
    if (args.privateNotes !== undefined) {
      patch.privateNotes = cleanReviewText(args.privateNotes, "Private notes");
    }
    if (args.feedback !== undefined) {
      patch.reviewFeedback = cleanReviewText(args.feedback, "Feedback");
    }
    if (args.format !== undefined) {
      patch.reviewFormat = args.format ?? undefined;
    }
    const now = Date.now();
    await ctx.db.patch("abstracts", abstract._id, {
      ...patch,
      reviewedBy: reviewer._id,
      reviewUpdatedAt: now,
    });
    return now;
  },
});

/**
 * Sends the decision built from the saved draft: accept (needs a format),
 * send back for edits or reject (both need feedback). Emails the
 * corresponding author.
 */
export const decide = mutation({
  args: {
    abstractId: v.id("abstracts"),
    decision: v.union(
      v.literal("accepted"),
      v.literal("sent_back"),
      v.literal("rejected"),
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const reviewer = await requireRole(ctx, ["academic_staff"]);
    const abstract = await ctx.db.get("abstracts", args.abstractId);
    if (!abstract) throw new Error("Abstract not found");
    if (!isUnderReview(abstract.status)) {
      throw new Error("Only abstracts under review can receive a decision");
    }
    const feedback = abstract.reviewFeedback?.trim() || undefined;
    if (args.decision === "accepted" && !abstract.reviewFormat) {
      throw new Error("Choose oral or poster before accepting");
    }
    const hasComments =
      (await unsentFeedbackComments(ctx, abstract._id)).length > 0;
    if (args.decision !== "accepted" && !feedback && !hasComments) {
      throw new Error("Write feedback to the author first");
    }
    const now = Date.now();
    const actor = { kind: "committee" as const, userId: reviewer._id };
    const commentCount = await releaseFeedbackComments(ctx, abstract._id, now);
    // The email points to highlighted comments; they are not copied into it.
    const commentLine =
      commentCount === 0
        ? undefined
        : `The committee also left ${commentCount === 1 ? "a comment" : `${commentCount} comments`} on highlighted passages of your abstract. Open it to read ${commentCount === 1 ? "it" : "them"}.`;
    const emailFeedback =
      [feedback, commentLine].filter(Boolean).join("\n\n") || undefined;

    if (args.decision === "sent_back") {
      await changeStatus(
        ctx,
        abstract,
        "revision_requested",
        actor,
        {
          revisionNote: feedback,
          revisionRequestedAt: now,
          reviewedBy: reviewer._id,
          reviewedAt: now,
        },
        { note: feedback },
      );
      const { base, owner } = await abstractEmailBase(ctx, abstract._id);
      await emailCorrespondingAuthor(
        ctx,
        owner,
        revisionRequestedEmail({ ...base, note: emailFeedback! }),
      );
      return null;
    }

    await changeStatus(ctx, abstract, args.decision, actor, {
      submitterFeedback: feedback,
      category: args.decision === "accepted" ? abstract.reviewFormat : abstract.category,
      reviewedBy: reviewer._id,
      reviewedAt: now,
    });
    const { base, owner } = await abstractEmailBase(ctx, abstract._id);
    await emailCorrespondingAuthor(
      ctx,
      owner,
      abstractDecisionEmail({
        ...base,
        decision: args.decision,
        feedback: emailFeedback,
        category: args.decision === "accepted" ? abstract.reviewFormat : undefined,
      }),
    );
    return null;
  },
});

const queueItemValidator = v.object({
  _id: v.id("abstracts"),
  code: v.string(),
  title: v.string(),
  submitterName: v.string(),
  submittedAt: v.optional(v.number()),
  status: abstractStatusValidator,
});

async function tabAbstracts(
  ctx: QueryCtx,
  tab: keyof typeof TAB_STATUSES,
  search: string | undefined,
): Promise<Doc<"abstracts">[]> {
  if (search && /^\d{6}$/.test(search)) {
    const found = await ctx.db
      .query("abstracts")
      .withIndex("by_code", (q) => q.eq("code", search))
      .take(1);
    return found.filter((abstract) =>
      (TAB_STATUSES[tab] as readonly string[]).includes(abstract.status),
    );
  }
  const results: Doc<"abstracts">[] = [];
  for (const status of TAB_STATUSES[tab]) {
    const rows = search
      ? await ctx.db
          .query("abstracts")
          .withSearchIndex("search_text", (q) =>
            q.search("searchText", search).eq("status", status),
          )
          .take(100)
      : await ctx.db
          .query("abstracts")
          .withIndex("by_status_and_submittedAt", (q) => q.eq("status", status))
          .take(QUEUE_LIMIT);
    results.push(...rows);
  }
  return results;
}

/**
 * One tab of the review queue. Pending lists the oldest submissions first so
 * nothing waits too long; the other tabs list the newest first.
 */
export const queue = query({
  args: {
    tab: tabValidator,
    search: v.optional(v.string()),
    researchCategory: v.optional(abstractResearchCategoryValidator),
  },
  returns: v.array(queueItemValidator),
  handler: async (ctx, args) => {
    await requireRole(ctx, ["academic_staff"]);
    const search = args.search?.trim() || undefined;
    const abstracts = (await tabAbstracts(ctx, args.tab, search)).filter(
      (abstract) =>
        args.researchCategory === undefined ||
        abstract.researchCategory === args.researchCategory,
    );
    if (!search) {
      const direction = args.tab === "pending" ? 1 : -1;
      abstracts.sort(
        (a, b) => direction * ((a.submittedAt ?? 0) - (b.submittedAt ?? 0)),
      );
    }
    const owners = new Map<string, string>();
    return await Promise.all(
      abstracts.slice(0, QUEUE_LIMIT).map(async (abstract) => {
        if (!owners.has(abstract.ownerId)) {
          const owner = await ctx.db.get("users", abstract.ownerId);
          owners.set(
            abstract.ownerId,
            owner ? submitterDisplayName(owner) || "Unknown" : "Unknown",
          );
        }
        return {
          _id: abstract._id,
          code: abstract.code,
          title: abstract.title,
          submitterName: owners.get(abstract.ownerId)!,
          submittedAt: abstract.submittedAt,
          status: abstract.status,
        };
      }),
    );
  },
});

/** Abstracts per tab, capped at 1000 each (shown as "999+"). */
export const queueCounts = query({
  args: {},
  returns: v.object({
    pending: v.number(),
    sent_back: v.number(),
    decided: v.number(),
  }),
  handler: async (ctx) => {
    await requireRole(ctx, ["academic_staff"]);
    async function count(tab: keyof typeof TAB_STATUSES) {
      let total = 0;
      for (const status of TAB_STATUSES[tab]) {
        const rows = await ctx.db
          .query("abstracts")
          .withIndex("by_status_and_submittedAt", (q) => q.eq("status", status))
          .take(COUNT_LIMIT);
        total += rows.length;
      }
      return total;
    }
    return {
      pending: await count("pending"),
      sent_back: await count("sent_back"),
      decided: await count("decided"),
    };
  },
});
