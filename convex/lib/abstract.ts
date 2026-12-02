import { v } from "convex/values";
import { affiliationValidator } from "./affiliation";
import {
  ABSTRACT_CATEGORIES,
  ABSTRACT_CHANGE_REQUEST_STATUSES,
  ABSTRACT_CHANGE_REQUEST_TYPES,
  ABSTRACT_STATUSES,
  ABSTRACT_RESEARCH_CATEGORIES,
  LEGACY_ABSTRACT_STATUSES,
  LEGACY_ABSTRACT_STUDY_TYPES,
} from "../../lib/formOptions";

const abstractCategoryLiterals = ABSTRACT_CATEGORIES.map((category) =>
  v.literal(category),
);
const abstractStatusLiterals = [
  ...ABSTRACT_STATUSES,
  ...LEGACY_ABSTRACT_STATUSES,
].map((status) => v.literal(status));
const currentStatusLiterals = ABSTRACT_STATUSES.map((status) => v.literal(status));

export const abstractCategoryValidator = v.union(
  ...(abstractCategoryLiterals as [
    (typeof abstractCategoryLiterals)[number],
    ...(typeof abstractCategoryLiterals)[number][],
  ]),
);

const abstractResearchCategoryLiterals = ABSTRACT_RESEARCH_CATEGORIES.map((type) =>
  v.literal(type),
);

export const abstractResearchCategoryValidator = v.union(
  ...(abstractResearchCategoryLiterals as [
    (typeof abstractResearchCategoryLiterals)[number],
    ...(typeof abstractResearchCategoryLiterals)[number][],
  ]),
);

const legacyStudyTypeLiterals = LEGACY_ABSTRACT_STUDY_TYPES.map((type) =>
  v.literal(type),
);

const legacyStudyTypeValidator = v.union(
  ...(legacyStudyTypeLiterals as [
    (typeof legacyStudyTypeLiterals)[number],
    ...(typeof legacyStudyTypeLiterals)[number][],
  ]),
);

/** A stored status, including the legacy `selected` (read as `accepted`). */
export const abstractStatusValidator = v.union(
  ...(abstractStatusLiterals as [
    (typeof abstractStatusLiterals)[number],
    ...(typeof abstractStatusLiterals)[number][],
  ]),
);

/** A status that new writes may use. */
export const currentAbstractStatusValidator = v.union(
  ...(currentStatusLiterals as [
    (typeof currentStatusLiterals)[number],
    ...(typeof currentStatusLiterals)[number][],
  ]),
);

const changeRequestTypeLiterals = ABSTRACT_CHANGE_REQUEST_TYPES.map((type) =>
  v.literal(type),
);
export const changeRequestTypeValidator = v.union(
  ...(changeRequestTypeLiterals as [
    (typeof changeRequestTypeLiterals)[number],
    ...(typeof changeRequestTypeLiterals)[number][],
  ]),
);

const changeRequestStatusLiterals = ABSTRACT_CHANGE_REQUEST_STATUSES.map(
  (status) => v.literal(status),
);
export const changeRequestStatusValidator = v.union(
  ...(changeRequestStatusLiterals as [
    (typeof changeRequestStatusLiterals)[number],
    ...(typeof changeRequestStatusLiterals)[number][],
  ]),
);

export const reviewScoresValidator = v.object({
  quality: v.optional(v.number()),
  originality: v.optional(v.number()),
  significance: v.optional(v.number()),
  clarity: v.optional(v.number()),
  validity: v.optional(v.number()),
});

export const abstractFileKindValidator = v.union(
  v.literal("paper"),
  v.literal("supplementary"),
);

export const richTextOpValidator = v.object({
  insert: v.string(),
  attributes: v.optional(
    v.object({
      bold: v.optional(v.boolean()),
      italic: v.optional(v.boolean()),
      underline: v.optional(v.boolean()),
      script: v.optional(v.union(v.literal("sub"), v.literal("super"))),
    }),
  ),
});

export const abstractAuthorValidator = v.object({
  name: v.string(),
  affiliationId: v.optional(v.id("affiliations")),
  /** Presenting author; several are allowed, faculty advisors never. */
  presenting: v.boolean(),
  facultyAdvisor: v.optional(v.boolean()),
  /**
   * Set by the system on the submitter's own row (the corresponding author),
   * never chosen in the UI. At most one row carries it.
   */
  isSubmitter: v.optional(v.boolean()),
});

export const abstractFields = {
  ownerId: v.id("users"),
  code: v.string(),
  title: v.string(),
  researchCategory: v.optional(abstractResearchCategoryValidator),
  /** Free-text description when `researchCategory` is "other". */
  researchCategoryOther: v.optional(v.string()),
  // Legacy study type, asked for before research categories replaced it.
  studyType: v.optional(legacyStudyTypeValidator),
  studyTypeOther: v.optional(v.string()),
  /** Structured author rows; replaces the legacy free-text `authors`. */
  authorList: v.optional(v.array(abstractAuthorValidator)),
  advisor: v.optional(v.string()),
  advisorAffiliationId: v.optional(v.id("affiliations")),
  /** Formatted abstract text (restricted Quill delta ops). */
  bodyRich: v.optional(v.array(richTextOpValidator)),
  /** Plain-text rendering of the abstract, used for search and email. */
  body: v.string(),
  keywords: v.array(v.string()),
  category: v.optional(abstractCategoryValidator),
  /** Confirms the author, affiliation, and abstract details are accurate. */
  affiliationDeclared: v.boolean(),
  // Legacy free-text fields from the template-upload workflow.
  authors: v.optional(v.string()),
  affiliation: v.optional(v.string()),
  status: abstractStatusValidator,
  /** First submission (UTC ms). Resubmissions are recorded as versions. */
  submittedAt: v.optional(v.number()),
  updatedAt: v.number(),
  withdrawnAt: v.optional(v.number()),
  withdrawnBy: v.optional(v.id("users")),
  withdrawalReason: v.optional(v.string()),
  /** The committee's message to the author when it asks for a revision. */
  revisionNote: v.optional(v.string()),
  revisionRequestedAt: v.optional(v.number()),
  /** Number of the latest snapshot in `abstractVersions`. */
  currentVersion: v.optional(v.number()),
  privateNotes: v.optional(v.string()),
  submitterFeedback: v.optional(v.string()),
  /**
   * The committee's draft review, autosaved and staff-only until a decision
   * is sent: scores per criterion (1–5), feedback for the author and the
   * chosen format. Deciding copies feedback to `submitterFeedback` (or
   * `revisionNote`) and the format to `category`.
   */
  reviewScores: v.optional(reviewScoresValidator),
  reviewFeedback: v.optional(v.string()),
  reviewFormat: v.optional(abstractCategoryValidator),
  reviewUpdatedAt: v.optional(v.number()),
  reviewedBy: v.optional(v.id("users")),
  reviewedAt: v.optional(v.number()),
  /**
   * Denormalized title, code, keywords, authors, affiliations, and submitter
   * details for the staff search index.
   */
  searchText: v.optional(v.string()),
};

export const abstractValidator = v.object({
  _id: v.id("abstracts"),
  _creationTime: v.number(),
  ownerId: v.id("users"),
  code: v.string(),
  title: v.string(),
  researchCategory: v.optional(abstractResearchCategoryValidator),
  researchCategoryOther: v.optional(v.string()),
  authorList: v.optional(v.array(abstractAuthorValidator)),
  advisor: v.optional(v.string()),
  advisorAffiliationId: v.optional(v.id("affiliations")),
  bodyRich: v.optional(v.array(richTextOpValidator)),
  body: v.string(),
  keywords: v.array(v.string()),
  category: v.optional(abstractCategoryValidator),
  affiliationDeclared: v.boolean(),
  authors: v.optional(v.string()),
  affiliation: v.optional(v.string()),
  status: abstractStatusValidator,
  submittedAt: v.optional(v.number()),
  updatedAt: v.number(),
  withdrawnAt: v.optional(v.number()),
  withdrawalReason: v.optional(v.string()),
  revisionNote: v.optional(v.string()),
  revisionRequestedAt: v.optional(v.number()),
  currentVersion: v.optional(v.number()),
  submitterFeedback: v.optional(v.string()),
  reviewedAt: v.optional(v.number()),
});

export const adminAbstractValidator = v.object({
  _id: v.id("abstracts"),
  _creationTime: v.number(),
  ...abstractFields,
});

export const abstractSummaryValidator = v.object({
  _id: v.id("abstracts"),
  _creationTime: v.number(),
  code: v.string(),
  title: v.string(),
  keywords: v.array(v.string()),
  category: v.optional(abstractCategoryValidator),
  status: abstractStatusValidator,
  updatedAt: v.number(),
  submittedAt: v.optional(v.number()),
  submitterFeedback: v.optional(v.string()),
  reviewedAt: v.optional(v.number()),
  wordCount: v.number(),
  revisionNote: v.optional(v.string()),
  revisionRequestedAt: v.optional(v.number()),
  withdrawnAt: v.optional(v.number()),
});

export const abstractFileFields = {
  ownerId: v.id("users"),
  abstractId: v.id("abstracts"),
  storageId: v.id("_storage"),
  fileName: v.string(),
  kind: v.optional(abstractFileKindValidator),
  contentType: v.optional(v.string()),
  size: v.number(),
  uploadedAt: v.number(),
};

export const abstractFileValidator = v.object({
  _id: v.id("abstractFiles"),
  _creationTime: v.number(),
  ...abstractFileFields,
});

export const abstractFileWithUrlValidator = v.object({
  _id: v.id("abstractFiles"),
  _creationTime: v.number(),
  ...abstractFileFields,
  url: v.union(v.string(), v.null()),
});

export const abstractDetailValidator = v.object({
  abstract: abstractValidator,
  /** Every affiliation referenced by the authors and advisor. */
  affiliations: v.array(affiliationValidator),
  files: v.array(abstractFileWithUrlValidator),
});

export const abstractOwnerValidator = v.object({
  _id: v.id("users"),
  name: v.optional(v.string()),
  email: v.optional(v.string()),
  firstName: v.optional(v.string()),
  otherName: v.optional(v.string()),
  lastName: v.optional(v.string()),
  institution: v.optional(v.string()),
});

export const adminAbstractSummaryValidator = v.object({
  abstract: v.object({
    _id: v.id("abstracts"),
    _creationTime: v.number(),
    code: v.string(),
    title: v.string(),
    keywords: v.array(v.string()),
    authorNames: v.array(v.string()),
    presentingNames: v.array(v.string()),
    currentVersion: v.optional(v.number()),
    researchCategory: v.optional(abstractResearchCategoryValidator),
    researchCategoryOther: v.optional(v.string()),
    category: v.optional(abstractCategoryValidator),
    status: abstractStatusValidator,
    submittedAt: v.optional(v.number()),
    updatedAt: v.number(),
    reviewedAt: v.optional(v.number()),
  }),
  owner: abstractOwnerValidator,
});

export const adminAbstractDetailValidator = v.object({
  abstract: adminAbstractValidator,
  owner: abstractOwnerValidator,
  affiliations: v.array(affiliationValidator),
  files: v.array(abstractFileWithUrlValidator),
});

export const abstractListFiltersValidator = v.object({
  search: v.optional(v.string()),
  /** A status, or "pending" for everything awaiting a decision. */
  status: v.optional(v.union(currentAbstractStatusValidator, v.literal("pending"))),
  /** A presentation category, or "none" for abstracts without one yet. */
  category: v.optional(v.union(abstractCategoryValidator, v.literal("none"))),
  /** Inclusive lower and exclusive upper bounds on `submittedAt`. */
  submittedFrom: v.optional(v.number()),
  submittedTo: v.optional(v.number()),
  reviewed: v.optional(v.union(v.literal("reviewed"), v.literal("unreviewed"))),
  researchCategory: v.optional(abstractResearchCategoryValidator),
  order: v.optional(v.union(v.literal("newest"), v.literal("oldest"))),
});

/** What a version snapshot freezes, with affiliation labels resolved. */
export const versionAuthorValidator = v.object({
  name: v.string(),
  affiliationId: v.optional(v.id("affiliations")),
  affiliationLabel: v.optional(v.string()),
  presenting: v.boolean(),
  facultyAdvisor: v.optional(v.boolean()),
  isSubmitter: v.optional(v.boolean()),
});

export const versionContentValidator = v.object({
  title: v.string(),
  researchCategory: v.optional(abstractResearchCategoryValidator),
  researchCategoryOther: v.optional(v.string()),
  studyType: v.optional(legacyStudyTypeValidator),
  studyTypeOther: v.optional(v.string()),
  authorList: v.array(versionAuthorValidator),
  advisor: v.optional(v.string()),
  advisorAffiliationLabel: v.optional(v.string()),
  bodyRich: v.optional(v.array(richTextOpValidator)),
  body: v.string(),
  keywords: v.array(v.string()),
  // Legacy free-text fields, kept so old submissions snapshot faithfully.
  authors: v.optional(v.string()),
  affiliation: v.optional(v.string()),
});

export const versionReasonValidator = v.union(
  v.literal("submission"),
  v.literal("resubmission"),
  v.literal("correction"),
  /** Snapshot of content that was submitted before versions existed. */
  v.literal("baseline"),
);

export const abstractVersionFields = {
  abstractId: v.id("abstracts"),
  version: v.number(),
  reason: versionReasonValidator,
  content: versionContentValidator,
  createdBy: v.id("users"),
  createdAt: v.number(),
  changeRequestId: v.optional(v.id("abstractChangeRequests")),
};

export const abstractVersionValidator = v.object({
  _id: v.id("abstractVersions"),
  _creationTime: v.number(),
  ...abstractVersionFields,
});

export const changeRequestFields = {
  abstractId: v.id("abstracts"),
  requestedBy: v.id("users"),
  type: changeRequestTypeValidator,
  /** Required for corrections (max 1000 characters); optional for withdrawals. */
  message: v.optional(v.string()),
  status: changeRequestStatusValidator,
  committeeResponse: v.optional(v.string()),
  handledBy: v.optional(v.id("users")),
  handledAt: v.optional(v.number()),
  createdAt: v.number(),
};

export const changeRequestValidator = v.object({
  _id: v.id("abstractChangeRequests"),
  _creationTime: v.number(),
  ...changeRequestFields,
});

/** What the author sees of their own requests (no committee member ids). */
export const ownerChangeRequestValidator = v.object({
  _id: v.id("abstractChangeRequests"),
  type: changeRequestTypeValidator,
  message: v.optional(v.string()),
  status: changeRequestStatusValidator,
  committeeResponse: v.optional(v.string()),
  handledAt: v.optional(v.number()),
  createdAt: v.number(),
});

export const auditActionValidator = v.union(
  v.literal("status_changed"),
  v.literal("change_request_created"),
  v.literal("change_request_applied"),
  v.literal("change_request_revision_requested"),
  v.literal("change_request_approved"),
  v.literal("change_request_declined"),
  v.literal("change_request_closed"),
  v.literal("correction_applied"),
);

export const abstractAuditFields = {
  abstractId: v.id("abstracts"),
  /** Who acted; absent for system actions such as migrations. */
  actorId: v.optional(v.id("users")),
  action: auditActionValidator,
  fromStatus: v.optional(abstractStatusValidator),
  toStatus: v.optional(abstractStatusValidator),
  changeRequestId: v.optional(v.id("abstractChangeRequests")),
  version: v.optional(v.number()),
  note: v.optional(v.string()),
  createdAt: v.number(),
};

export const abstractAuditEntryValidator = v.object({
  _id: v.id("abstractAuditLog"),
  _creationTime: v.number(),
  ...abstractAuditFields,
  actorName: v.optional(v.string()),
});
