import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v } from "convex/values";
import { getAbstractProblems } from "../lib/abstractForm";
import {
  canApplyCorrection,
  canAuthorWithdraw,
  canRequestCorrection,
  canRequestWithdrawal,
  isUnderReview,
  MAX_CHANGE_REQUEST_MESSAGE_LENGTH,
  MAX_COMMITTEE_RESPONSE_LENGTH,
  MAX_OPEN_CORRECTIONS,
  MAX_REVISION_NOTE_LENGTH,
  normalizeStatus,
} from "../lib/abstractWorkflow";
import { submitterDisplayName } from "../lib/authorRoles";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  MutationCtx,
  query,
} from "./_generated/server";
import { getOwnedAbstractOrThrow } from "./abstracts";
import {
  abstractAuditEntryValidator,
  abstractStatusValidator,
  abstractVersionValidator,
  changeRequestStatusValidator,
  changeRequestTypeValidator,
  changeRequestValidator,
  ownerChangeRequestValidator,
} from "./lib/abstract";
import {
  draftValidator,
  normalizeDraft,
  refreshSearchText,
} from "./lib/abstractContent";
import {
  abstractEmailBase,
  changeStatus,
  closeOpenRequests,
  emailCommittee,
  emailCorrespondingAuthor,
  ensureBaselineVersion,
  logAudit,
  ownerLabel,
  recordVersion,
} from "./lib/abstractWorkflow";
import { requireAffiliation } from "./lib/affiliation";
import { getCurrentUser, requireRole } from "./lib/auth";
import {
  abstractWithdrawnEmail,
  changeRequestOutcomeEmail,
  committeeAlertEmail,
  correctionReceivedEmail,
  revisionRequestedEmail,
} from "./lib/emailTemplates";
import { getSiteUrl } from "./notifications";

/** Collapses whitespace and enforces a maximum length. */
function cleanText(
  value: string | undefined,
  max: number,
  what: string,
): string | undefined {
  const text = value?.replace(/\r\n/g, "\n").trim();
  if (!text) return undefined;
  if (text.length > max) {
    throw new Error(`${what} must be at most ${max} characters`);
  }
  return text;
}

function requireText(value: string, max: number, what: string): string {
  const text = cleanText(value, max, what);
  if (!text) throw new Error(`${what} is required`);
  return text;
}

async function openRequests(
  ctx: MutationCtx,
  abstractId: Id<"abstracts">,
  type: "correction" | "withdrawal",
  limit: number,
) {
  return await ctx.db
    .query("abstractChangeRequests")
    .withIndex("by_abstractId_and_type_and_status", (q) =>
      q.eq("abstractId", abstractId).eq("type", type).eq("status", "open"),
    )
    .take(limit);
}

async function getOpenRequestOrThrow(
  ctx: MutationCtx,
  changeRequestId: Id<"abstractChangeRequests">,
) {
  const request = await ctx.db.get("abstractChangeRequests", changeRequestId);
  if (!request) throw new Error("Request not found");
  if (request.status !== "open") {
    throw new Error("This request has already been handled");
  }
  return request;
}

async function handleRequest(
  ctx: MutationCtx,
  request: Doc<"abstractChangeRequests">,
  status: Doc<"abstractChangeRequests">["status"],
  committeeId: Id<"users">,
  response: string | undefined,
) {
  await ctx.db.patch("abstractChangeRequests", request._id, {
    status,
    committeeResponse: response,
    handledBy: committeeId,
    handledAt: Date.now(),
  });
  const action = {
    applied: "change_request_applied",
    revision_requested: "change_request_revision_requested",
    approved: "change_request_approved",
    declined: "change_request_declined",
    open: "change_request_created",
  } as const;
  await logAudit(ctx, request.abstractId, {
    actorId: committeeId,
    action: action[status],
    changeRequestId: request._id,
    note: response,
  });
}

function adminUrl(abstractId: Id<"abstracts">) {
  return getSiteUrl(`/admin/abstracts/${abstractId}`);
}

// ---------------------------------------------------------------------------
// Author actions. Every one checks that the caller owns (uploaded) the
// abstract, which makes them its corresponding author.
// ---------------------------------------------------------------------------

/** submitted | resubmitted | revision_requested → withdrawn, by the author. */
export const withdraw = mutation({
  args: {
    abstractId: v.id("abstracts"),
    reason: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    const abstract = await getOwnedAbstractOrThrow(ctx, user._id, args.abstractId);
    if (normalizeStatus(abstract.status) === "accepted") {
      throw new Error(
        "Accepted abstracts can't be withdrawn directly. Request withdrawal instead",
      );
    }
    if (!canAuthorWithdraw(abstract.status)) {
      throw new Error("This abstract can't be withdrawn");
    }
    const reason = cleanText(
      args.reason,
      MAX_CHANGE_REQUEST_MESSAGE_LENGTH,
      "The reason",
    );
    const now = Date.now();
    await changeStatus(
      ctx,
      abstract,
      "withdrawn",
      { kind: "author", userId: user._id },
      { withdrawnAt: now, withdrawnBy: user._id, withdrawalReason: reason },
      { note: reason },
    );
    await closeOpenRequests(
      ctx,
      abstract._id,
      user._id,
      "Closed because the abstract was withdrawn.",
    );

    const { base, owner } = await abstractEmailBase(ctx, abstract._id);
    await emailCorrespondingAuthor(
      ctx,
      owner,
      abstractWithdrawnEmail({ ...base, byCommittee: false, withdrawnAt: now, reason }),
    );
    await emailCommittee(
      ctx,
      committeeAlertEmail({
        kind: "withdrawn",
        title: base.title,
        submissionId: base.submissionId,
        correspondingAuthor: ownerLabel(owner),
        message: reason,
        url: adminUrl(abstract._id),
      }),
    );
    return null;
  },
});

/** Accepted abstracts: asks the committee to withdraw. Status stays accepted. */
export const requestWithdrawal = mutation({
  args: {
    abstractId: v.id("abstracts"),
    message: v.optional(v.string()),
  },
  returns: v.id("abstractChangeRequests"),
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    const abstract = await getOwnedAbstractOrThrow(ctx, user._id, args.abstractId);
    if (!canRequestWithdrawal(abstract.status)) {
      throw new Error("Only accepted abstracts need a withdrawal request");
    }
    if ((await openRequests(ctx, abstract._id, "withdrawal", 1)).length > 0) {
      throw new Error("A withdrawal request for this abstract is already open");
    }
    const message = cleanText(
      args.message,
      MAX_CHANGE_REQUEST_MESSAGE_LENGTH,
      "The message",
    );
    const requestId = await ctx.db.insert("abstractChangeRequests", {
      abstractId: abstract._id,
      requestedBy: user._id,
      type: "withdrawal",
      message,
      status: "open",
      createdAt: Date.now(),
    });
    await logAudit(ctx, abstract._id, {
      actorId: user._id,
      action: "change_request_created",
      changeRequestId: requestId,
      note: message,
    });
    const { base, owner } = await abstractEmailBase(ctx, abstract._id);
    await emailCommittee(
      ctx,
      committeeAlertEmail({
        kind: "withdrawal_request",
        title: base.title,
        submissionId: base.submissionId,
        correspondingAuthor: ownerLabel(owner),
        message,
        url: adminUrl(abstract._id),
      }),
    );
    return requestId;
  },
});

/** A small fix to a locked abstract, handled by the committee. */
export const requestCorrection = mutation({
  args: {
    abstractId: v.id("abstracts"),
    message: v.string(),
  },
  returns: v.id("abstractChangeRequests"),
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    const abstract = await getOwnedAbstractOrThrow(ctx, user._id, args.abstractId);
    if (!canRequestCorrection(abstract.status)) {
      throw new Error(
        normalizeStatus(abstract.status) === "revision_requested"
          ? "This abstract is unlocked for revision. Edit it directly instead"
          : "Corrections can't be requested for this abstract",
      );
    }
    const message = requireText(
      args.message,
      MAX_CHANGE_REQUEST_MESSAGE_LENGTH,
      "A description of the correction",
    );
    const open = await openRequests(
      ctx,
      abstract._id,
      "correction",
      MAX_OPEN_CORRECTIONS,
    );
    if (open.length >= MAX_OPEN_CORRECTIONS) {
      throw new Error(
        `You already have ${MAX_OPEN_CORRECTIONS} open correction requests for this abstract. Please wait for the committee to respond`,
      );
    }
    const now = Date.now();
    const requestId = await ctx.db.insert("abstractChangeRequests", {
      abstractId: abstract._id,
      requestedBy: user._id,
      type: "correction",
      message,
      status: "open",
      createdAt: now,
    });
    await logAudit(ctx, abstract._id, {
      actorId: user._id,
      action: "change_request_created",
      changeRequestId: requestId,
      note: message,
    });
    const { base, owner } = await abstractEmailBase(ctx, abstract._id);
    await emailCorrespondingAuthor(
      ctx,
      owner,
      correctionReceivedEmail({ ...base, message, receivedAt: now }),
    );
    await emailCommittee(
      ctx,
      committeeAlertEmail({
        kind: "correction",
        title: base.title,
        submissionId: base.submissionId,
        correspondingAuthor: ownerLabel(owner),
        message,
        url: adminUrl(abstract._id),
      }),
    );
    return requestId;
  },
});

/** The author's own requests and the committee's responses, newest first. */
export const listMyChangeRequests = query({
  args: { abstractId: v.id("abstracts") },
  returns: v.array(ownerChangeRequestValidator),
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    const abstract = await ctx.db.get("abstracts", args.abstractId);
    if (!abstract || abstract.ownerId !== user._id) {
      return [];
    }
    const requests = await ctx.db
      .query("abstractChangeRequests")
      .withIndex("by_abstractId", (q) => q.eq("abstractId", abstract._id))
      .order("desc")
      .take(100);
    return requests.map((request) => ({
      _id: request._id,
      type: request.type,
      message: request.message,
      status: request.status,
      committeeResponse: request.committeeResponse,
      handledAt: request.handledAt,
      createdAt: request.createdAt,
    }));
  },
});

// ---------------------------------------------------------------------------
// Committee actions (academic staff and super admins).
// ---------------------------------------------------------------------------

/**
 * submitted | resubmitted → revision_requested. Unlocks the abstract for the
 * author until they resubmit. Optionally answers a correction request.
 */
export const requestRevision = mutation({
  args: {
    abstractId: v.id("abstracts"),
    note: v.string(),
    changeRequestId: v.optional(v.id("abstractChangeRequests")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const committee = await requireRole(ctx, ["academic_staff"]);
    const abstract = await ctx.db.get("abstracts", args.abstractId);
    if (!abstract) throw new Error("Abstract not found");
    const note = requireText(args.note, MAX_REVISION_NOTE_LENGTH, "A note to the author");
    const request = args.changeRequestId
      ? await getOpenRequestOrThrow(ctx, args.changeRequestId)
      : null;
    if (request && (request.abstractId !== abstract._id || request.type !== "correction")) {
      throw new Error("That request does not belong to this abstract");
    }
    if (!isUnderReview(abstract.status)) {
      throw new Error(
        "A revision can only be requested while the abstract is under review. Apply the correction directly instead",
      );
    }
    const now = Date.now();
    await changeStatus(
      ctx,
      abstract,
      "revision_requested",
      { kind: "committee", userId: committee._id },
      { revisionNote: note, revisionRequestedAt: now },
      { note, changeRequestId: request?._id },
    );
    if (request) {
      await handleRequest(ctx, request, "revision_requested", committee._id, note);
    }
    const { base, owner } = await abstractEmailBase(ctx, abstract._id);
    await emailCorrespondingAuthor(ctx, owner, revisionRequestedEmail({ ...base, note }));
    return null;
  },
});

/**
 * Edits a locked abstract on the author's behalf. Same validation as a
 * submission, including the presenting-author rules; creates a new version.
 */
export const applyCorrection = mutation({
  args: {
    abstractId: v.id("abstracts"),
    changeRequestId: v.optional(v.id("abstractChangeRequests")),
    response: v.optional(v.string()),
    content: draftValidator,
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    const committee = await requireRole(ctx, ["academic_staff"]);
    const abstract = await ctx.db.get("abstracts", args.abstractId);
    if (!abstract) throw new Error("Abstract not found");
    if (!canApplyCorrection(abstract.status)) {
      throw new Error(
        "Corrections can only be applied to submitted, resubmitted or accepted abstracts",
      );
    }
    const request = args.changeRequestId
      ? await getOpenRequestOrThrow(ctx, args.changeRequestId)
      : null;
    if (request && (request.abstractId !== abstract._id || request.type !== "correction")) {
      throw new Error("That request does not belong to this abstract");
    }
    const response = cleanText(
      args.response,
      MAX_COMMITTEE_RESPONSE_LENGTH,
      "The response",
    );
    const owner = await ctx.db.get("users", abstract.ownerId);
    if (!owner) throw new Error("Abstract owner not found");

    const content = await normalizeDraft(
      ctx,
      // The author's declaration stands; the committee can't change it.
      { ...args.content, affiliationDeclared: abstract.affiliationDeclared },
      owner,
    );
    const problems = getAbstractProblems({
      ...content,
      bodyText: content.body,
    }).filter((problem) => problem.step !== "review");
    if (problems.length > 0) {
      throw new Error(problems.map((problem) => problem.message).join(" "));
    }
    for (const author of content.authorList) {
      if (author.affiliationId) await requireAffiliation(ctx, author.affiliationId);
    }

    await ensureBaselineVersion(ctx, abstract, committee._id);
    await ctx.db.patch("abstracts", abstract._id, {
      ...content,
      updatedAt: Date.now(),
    });
    const version = await recordVersion(ctx, abstract._id, {
      reason: "correction",
      createdBy: committee._id,
      changeRequestId: request?._id,
    });
    await logAudit(ctx, abstract._id, {
      actorId: committee._id,
      action: "correction_applied",
      changeRequestId: request?._id,
      version,
      note: response,
    });
    if (request) {
      await handleRequest(ctx, request, "applied", committee._id, response);
    }
    await refreshSearchText(ctx, abstract._id);

    const { base } = await abstractEmailBase(ctx, abstract._id);
    await emailCorrespondingAuthor(
      ctx,
      owner,
      changeRequestOutcomeEmail({
        ...base,
        outcome: "correction_applied",
        response,
        version,
      }),
    );
    return version;
  },
});

/** Declines a correction or withdrawal request; a response is required. */
export const declineRequest = mutation({
  args: {
    changeRequestId: v.id("abstractChangeRequests"),
    response: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const committee = await requireRole(ctx, ["academic_staff"]);
    const request = await getOpenRequestOrThrow(ctx, args.changeRequestId);
    const response = requireText(
      args.response,
      MAX_COMMITTEE_RESPONSE_LENGTH,
      "A response to the author",
    );
    await handleRequest(ctx, request, "declined", committee._id, response);
    const { base, owner } = await abstractEmailBase(ctx, request.abstractId);
    await emailCorrespondingAuthor(
      ctx,
      owner,
      changeRequestOutcomeEmail({
        ...base,
        outcome:
          request.type === "correction"
            ? "correction_declined"
            : "withdrawal_declined",
        response,
      }),
    );
    return null;
  },
});

/** accepted → withdrawn, only by approving the author's withdrawal request. */
export const approveWithdrawal = mutation({
  args: {
    changeRequestId: v.id("abstractChangeRequests"),
    response: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const committee = await requireRole(ctx, ["academic_staff"]);
    const request = await getOpenRequestOrThrow(ctx, args.changeRequestId);
    if (request.type !== "withdrawal") {
      throw new Error("Only withdrawal requests can be approved");
    }
    const abstract = await ctx.db.get("abstracts", request.abstractId);
    if (!abstract) throw new Error("Abstract not found");
    const response = cleanText(
      args.response,
      MAX_COMMITTEE_RESPONSE_LENGTH,
      "The response",
    );
    const now = Date.now();
    await changeStatus(
      ctx,
      abstract,
      "withdrawn",
      { kind: "committee", userId: committee._id },
      {
        withdrawnAt: now,
        withdrawnBy: committee._id,
        withdrawalReason: request.message,
      },
      { note: response, changeRequestId: request._id },
    );
    await handleRequest(ctx, request, "approved", committee._id, response);
    await closeOpenRequests(
      ctx,
      abstract._id,
      committee._id,
      "Closed because the abstract was withdrawn.",
      request._id,
    );
    const { base, owner } = await abstractEmailBase(ctx, abstract._id);
    await emailCorrespondingAuthor(
      ctx,
      owner,
      abstractWithdrawnEmail({
        ...base,
        byCommittee: true,
        withdrawnAt: now,
        reason: request.message,
        response,
      }),
    );
    return null;
  },
});

const queueItemValidator = v.object({
  request: changeRequestValidator,
  abstract: v.object({
    _id: v.id("abstracts"),
    code: v.string(),
    title: v.string(),
    status: abstractStatusValidator,
  }),
  correspondingAuthor: v.object({
    name: v.string(),
    email: v.optional(v.string()),
  }),
});

/** The committee's change-request queue, newest first. */
export const listChangeRequests = query({
  args: {
    paginationOpts: paginationOptsValidator,
    type: v.optional(changeRequestTypeValidator),
    status: v.optional(changeRequestStatusValidator),
  },
  returns: paginationResultValidator(queueItemValidator),
  handler: async (ctx, args) => {
    await requireRole(ctx, ["academic_staff"]);
    const table = ctx.db.query("abstractChangeRequests");
    const { type, status } = args;
    const indexed =
      type !== undefined
        ? table.withIndex("by_type_and_status", (q) =>
            status === undefined ? q.eq("type", type) : q.eq("type", type).eq("status", status),
          )
        : status !== undefined
          ? table.withIndex("by_status", (q) => q.eq("status", status))
          : table;
    const result = await indexed.order("desc").paginate(args.paginationOpts);
    const page = await Promise.all(
      result.page.map(async (request) => {
        const abstract = await ctx.db.get("abstracts", request.abstractId);
        const owner = abstract ? await ctx.db.get("users", abstract.ownerId) : null;
        return {
          request,
          abstract: {
            _id: request.abstractId,
            code: abstract?.code ?? "",
            title: abstract?.title ?? "Deleted abstract",
            status: abstract?.status ?? "withdrawn",
          },
          correspondingAuthor: {
            name: owner ? submitterDisplayName(owner) || "Unknown" : "Unknown",
            email: owner?.email,
          },
        };
      }),
    );
    return { ...result, page };
  },
});

/** Open requests, for the admin sidebar badge. Capped at 100. */
export const countOpenChangeRequests = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    await requireRole(ctx, ["academic_staff"]);
    const open = await ctx.db
      .query("abstractChangeRequests")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .take(100);
    return open.length;
  },
});

/** Versions, change requests and the audit log for one abstract (admin only). */
export const getAdminWorkflow = query({
  args: { abstractId: v.id("abstracts") },
  returns: v.object({
    versions: v.array(abstractVersionValidator),
    requests: v.array(changeRequestValidator),
    audit: v.array(abstractAuditEntryValidator),
  }),
  handler: async (ctx, args) => {
    await requireRole(ctx, ["academic_staff"]);
    const versions = await ctx.db
      .query("abstractVersions")
      .withIndex("by_abstractId_and_version", (q) =>
        q.eq("abstractId", args.abstractId),
      )
      .order("desc")
      .take(50);
    const requests = await ctx.db
      .query("abstractChangeRequests")
      .withIndex("by_abstractId", (q) => q.eq("abstractId", args.abstractId))
      .order("desc")
      .take(100);
    const entries = await ctx.db
      .query("abstractAuditLog")
      .withIndex("by_abstractId", (q) => q.eq("abstractId", args.abstractId))
      .order("desc")
      .take(200);
    const names = new Map<Id<"users">, string>();
    for (const entry of entries) {
      if (entry.actorId && !names.has(entry.actorId)) {
        const actor = await ctx.db.get("users", entry.actorId);
        names.set(
          entry.actorId,
          actor ? submitterDisplayName(actor) || "Unknown" : "Deleted user",
        );
      }
    }
    return {
      versions,
      requests,
      audit: entries.map((entry) => ({
        ...entry,
        actorName: entry.actorId ? names.get(entry.actorId) : undefined,
      })),
    };
  },
});

// ---------------------------------------------------------------------------
// Migrations. Run once after deploying the schema:
//   npx convex run abstractWorkflow:migrateAbstracts '{"cursor": null}'
// ---------------------------------------------------------------------------

/**
 * Rewrites the legacy `selected` status to `accepted` and gives abstracts
 * submitted before versioning a baseline snapshot (version 1).
 */
export const migrateAbstracts = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("abstracts").paginate({
      cursor: args.cursor,
      numItems: 50,
    });
    for (const abstract of page.page) {
      if (abstract.status === "selected") {
        await ctx.db.patch("abstracts", abstract._id, { status: "accepted" });
        await logAudit(ctx, abstract._id, {
          action: "status_changed",
          fromStatus: "selected",
          toStatus: "accepted",
          note: "Legacy status renamed by migration.",
        });
      }
      if (abstract.status !== "draft" && abstract.currentVersion === undefined) {
        await recordVersion(ctx, abstract._id, {
          reason: "baseline",
          createdBy: abstract.ownerId,
        });
      }
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.abstractWorkflow.migrateAbstracts, {
        cursor: page.continueCursor,
      });
    }
    return null;
  },
});
