import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  abstractAuditFields,
  abstractFields,
  abstractFileFields,
  abstractVersionFields,
  changeRequestFields,
} from "./lib/abstract";
import { abstractCommentFields } from "./lib/abstractComment";
import { affiliationFields } from "./lib/affiliation";
import { announcementFields, keyDateFields } from "./lib/content";
import {
  mailInboxFields,
  mailInboxMemberFields,
  mailScheduledEmailFields,
  mailThreadFields,
  mailUploadFields,
  mailWebhookEventFields,
} from "./lib/mail";
import { notificationCampaignFields } from "./lib/notification";
import { userFields } from "./lib/profile";

export default defineSchema({
  ...authTables,
  users: defineTable(userFields)
    .index("email", ["email"])
    .index("by_normalizedEmail", ["normalizedEmail"])
    .index("phone", ["phone"])
    .index("by_role", ["role"])
    .index("by_wantsNotifications", ["wantsNotifications"])
    .index("by_affiliationId", ["affiliationId"])
    .index("by_participantCategory", ["participantCategory"])
    .searchIndex("search_users", {
      searchField: "searchText",
      filterFields: ["role", "participantCategory", "affiliationId"],
    }),
  affiliations: defineTable(affiliationFields)
    .index("by_status_and_university", ["status", "university"])
    .index("by_normalizedKey", ["normalizedKey"])
    .index("by_createdBy_and_status", ["createdBy", "status"]),
  abstracts: defineTable(abstractFields)
    .index("by_ownerId", ["ownerId"])
    .index("by_ownerId_and_status", ["ownerId", "status"])
    .index("by_status_and_submittedAt", ["status", "submittedAt"])
    .index("by_code", ["code"])
    .index("by_category_and_submittedAt", ["category", "submittedAt"])
    .index("by_submittedAt", ["submittedAt"])
    .searchIndex("search_text", {
      searchField: "searchText",
      filterFields: ["status", "category"],
    }),
  /** Immutable snapshots taken on every submit, resubmit and applied correction. */
  abstractVersions: defineTable(abstractVersionFields).index(
    "by_abstractId_and_version",
    ["abstractId", "version"],
  ),
  abstractChangeRequests: defineTable(changeRequestFields)
    .index("by_abstractId", ["abstractId"])
    .index("by_abstractId_and_type_and_status", ["abstractId", "type", "status"])
    .index("by_status", ["status"])
    .index("by_type_and_status", ["type", "status"]),
  /** Admin-only record of every status change and change-request action. */
  abstractAuditLog: defineTable(abstractAuditFields).index("by_abstractId", [
    "abstractId",
  ]),
  /** Highlight comments from the committee; see convex/abstractComments.ts. */
  abstractComments: defineTable(abstractCommentFields).index("by_abstractId", [
    "abstractId",
  ]),
  abstractFiles: defineTable(abstractFileFields)
    .index("by_ownerId", ["ownerId"])
    .index("by_abstractId", ["abstractId"])
    .index("by_ownerId_and_abstractId", ["ownerId", "abstractId"]),
  announcements: defineTable(announcementFields)
    .index("by_slug", ["slug"])
    .index("by_status_and_publishedAt", ["status", "publishedAt"])
    .searchIndex("search_title", {
      searchField: "title",
      filterFields: ["status"],
    }),
  keyDates: defineTable(keyDateFields)
    .index("by_sortOrder", ["sortOrder"])
    .index("by_published_and_sortOrder", ["published", "sortOrder"]),
  notificationCampaigns: defineTable(notificationCampaignFields),
  mailInboxes: defineTable(mailInboxFields)
    .index("by_address", ["address"])
    .index("by_resendInboxId", ["resendInboxId"]),
  mailInboxMembers: defineTable(mailInboxMemberFields)
    .index("by_userId", ["userId"])
    .index("by_inboxId_and_userId", ["inboxId", "userId"]),
  mailThreads: defineTable(mailThreadFields)
    .index("by_resendThreadId", ["resendThreadId"])
    .index("by_inboxId_and_folder_and_lastActivityAt", [
      "inboxId",
      "folder",
      "lastActivityAt",
    ])
    .index("by_inboxId_and_folder_and_read", ["inboxId", "folder", "read"]),
  mailUploads: defineTable(mailUploadFields).index("by_storageId", [
    "storageId",
  ]),
  mailScheduledEmails: defineTable(mailScheduledEmailFields).index(
    "by_inboxId_and_sendAt",
    ["inboxId", "sendAt"],
  ),
  mailWebhookEvents: defineTable(mailWebhookEventFields).index("by_svixId", [
    "svixId",
  ]),
  messages: defineTable({
    body: v.string(),
    user: v.id("users"),
  }),
});
