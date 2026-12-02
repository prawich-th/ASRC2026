import { Infer, v } from "convex/values";
import {
  AbstractStatus,
  assertTransition,
  normalizeStatus,
  WorkflowActor,
} from "../../lib/abstractWorkflow";
import {
  formatAuthorsPlain,
  submitterDisplayName,
} from "../../lib/authorRoles";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx } from "../_generated/server";
import { EmailContent } from "./emailTemplates";
import { getSiteUrl, queueTransactionalEmail } from "../notifications";
import { abstractAuditFields, versionReasonValidator } from "./abstract";
import { buildVersionContent } from "./abstractContent";

const auditEntryValidator = v.object(abstractAuditFields);
type AuditEntry = Omit<
  Infer<typeof auditEntryValidator>,
  "createdAt" | "abstractId"
>;

export async function logAudit(
  ctx: MutationCtx,
  abstractId: Id<"abstracts">,
  entry: AuditEntry,
): Promise<void> {
  await ctx.db.insert("abstractAuditLog", {
    abstractId,
    ...entry,
    createdAt: Date.now(),
  });
}

/**
 * Freezes the abstract's current content as the next version. Snapshots are
 * only ever inserted, never patched.
 */
export async function recordVersion(
  ctx: MutationCtx,
  abstractId: Id<"abstracts">,
  args: {
    reason: Infer<typeof versionReasonValidator>;
    createdBy: Id<"users">;
    changeRequestId?: Id<"abstractChangeRequests">;
  },
): Promise<number> {
  const abstract = await ctx.db.get("abstracts", abstractId);
  if (!abstract) throw new Error("Abstract not found");
  const latest = await ctx.db
    .query("abstractVersions")
    .withIndex("by_abstractId_and_version", (q) => q.eq("abstractId", abstractId))
    .order("desc")
    .first();
  const version = (latest?.version ?? 0) + 1;
  await ctx.db.insert("abstractVersions", {
    abstractId,
    version,
    reason: args.reason,
    content: await buildVersionContent(ctx, abstract),
    createdBy: args.createdBy,
    createdAt: Date.now(),
    changeRequestId: args.changeRequestId,
  });
  await ctx.db.patch("abstracts", abstractId, { currentVersion: version });
  return version;
}

/**
 * Abstracts submitted before snapshots existed get a baseline version first,
 * so a correction always has something to diff against.
 */
export async function ensureBaselineVersion(
  ctx: MutationCtx,
  abstract: Doc<"abstracts">,
  actorId: Id<"users">,
): Promise<void> {
  if (abstract.currentVersion !== undefined || abstract.status === "draft") {
    return;
  }
  await recordVersion(ctx, abstract._id, {
    reason: "baseline",
    createdBy: actorId,
  });
}

/**
 * The one place statuses change: checks the transition table, applies the
 * patch and writes the audit entry. Throws on any transition not allowed.
 */
export async function changeStatus(
  ctx: MutationCtx,
  abstract: Doc<"abstracts">,
  to: AbstractStatus,
  actor: { kind: WorkflowActor; userId: Id<"users"> },
  extra: Partial<Doc<"abstracts">> = {},
  audit: { note?: string; changeRequestId?: Id<"abstractChangeRequests"> } = {},
): Promise<void> {
  assertTransition(abstract.status, to, actor.kind);
  const now = Date.now();
  await ctx.db.patch("abstracts", abstract._id, {
    ...extra,
    status: to,
    updatedAt: now,
  });
  await logAudit(ctx, abstract._id, {
    actorId: actor.userId,
    action: "status_changed",
    fromStatus: normalizeStatus(abstract.status),
    toStatus: to,
    note: audit.note,
    changeRequestId: audit.changeRequestId,
  });
}

/** Closes every open request once the abstract has left review for good. */
export async function closeOpenRequests(
  ctx: MutationCtx,
  abstractId: Id<"abstracts">,
  actorId: Id<"users">,
  response: string,
  except?: Id<"abstractChangeRequests">,
): Promise<void> {
  for (const type of ["correction", "withdrawal"] as const) {
    const open = await ctx.db
      .query("abstractChangeRequests")
      .withIndex("by_abstractId_and_type_and_status", (q) =>
        q.eq("abstractId", abstractId).eq("type", type).eq("status", "open"),
      )
      .take(50);
    for (const request of open) {
      if (request._id === except) continue;
      await ctx.db.patch("abstractChangeRequests", request._id, {
        status: "declined",
        committeeResponse: response,
        handledBy: actorId,
        handledAt: Date.now(),
      });
      await logAudit(ctx, abstractId, {
        actorId,
        action: "change_request_closed",
        changeRequestId: request._id,
        note: response,
      });
    }
  }
}

/** Fields every abstract email shares: title, code, link and author line. */
export async function abstractEmailBase(
  ctx: MutationCtx,
  abstractId: Id<"abstracts">,
) {
  const abstract = await ctx.db.get("abstracts", abstractId);
  if (!abstract) throw new Error("Abstract not found");
  const owner = await ctx.db.get("users", abstract.ownerId);
  return {
    abstract,
    owner,
    base: {
      title: abstract.title,
      submissionId: abstract.code,
      url: getSiteUrl(`/abstracts/${abstract._id}`),
      authors: formatAuthorsPlain(
        abstract.authorList ?? [],
        owner ?? undefined,
        abstract.advisor,
      ),
    },
  };
}

/** Emails the corresponding author: always the abstract's owner. */
export async function emailCorrespondingAuthor(
  ctx: MutationCtx,
  owner: Doc<"users"> | null,
  content: EmailContent,
): Promise<void> {
  await queueTransactionalEmail(ctx, owner?.email, content);
}

/**
 * Copies committee alerts to the mailbox in COMMITTEE_EMAIL when it is set.
 * The admin change-request queue shows the same items either way.
 */
export async function emailCommittee(
  ctx: MutationCtx,
  content: EmailContent,
): Promise<void> {
  const address = process.env.COMMITTEE_EMAIL;
  if (address) {
    await queueTransactionalEmail(ctx, address, content);
  }
}

export function ownerLabel(owner: Doc<"users"> | null): string {
  if (!owner) return "Unknown";
  const name = submitterDisplayName(owner);
  return owner.email && name !== owner.email ? `${name} <${owner.email}>` : name;
}
