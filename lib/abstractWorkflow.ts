import {
  ABSTRACT_CHANGE_REQUEST_STATUSES,
  ABSTRACT_CHANGE_REQUEST_TYPES,
  ABSTRACT_STATUSES,
  LEGACY_ABSTRACT_STATUSES,
} from "./formOptions";

export type AbstractStatus = (typeof ABSTRACT_STATUSES)[number];
/** A status as stored, which may still be a legacy value. */
export type StoredAbstractStatus =
  | AbstractStatus
  | (typeof LEGACY_ABSTRACT_STATUSES)[number];
export type ChangeRequestType = (typeof ABSTRACT_CHANGE_REQUEST_TYPES)[number];
export type ChangeRequestStatus =
  (typeof ABSTRACT_CHANGE_REQUEST_STATUSES)[number];

/**
 * First submissions close at 31 January 2027 23:59 ICT (UTC+7). Stored as the
 * first instant that is too late: 1 February 2027 00:00 ICT, in UTC.
 */
export const SUBMISSION_DEADLINE_LABEL = "31 January 2027, 23:59 ICT";
export const SUBMISSION_CLOSES_AT = Date.UTC(2027, 0, 31, 17, 0, 0);

export function isBeforeSubmissionDeadline(nowMs: number): boolean {
  return nowMs < SUBMISSION_CLOSES_AT;
}

/** Correction requests: message length and how many may be open at once. */
export const MAX_CHANGE_REQUEST_MESSAGE_LENGTH = 1000;
export const MAX_OPEN_CORRECTIONS = 5;
export const MAX_COMMITTEE_RESPONSE_LENGTH = 1000;
export const MAX_REVISION_NOTE_LENGTH = 2000;

export function normalizeStatus(status: StoredAbstractStatus): AbstractStatus {
  return status === "selected" ? "accepted" : status;
}

export type WorkflowActor = "author" | "committee";

/** Every allowed status change and who may make it. Anything else is refused. */
export const ABSTRACT_TRANSITIONS: ReadonlyArray<{
  from: AbstractStatus;
  to: AbstractStatus;
  actor: WorkflowActor;
}> = [
  { from: "draft", to: "submitted", actor: "author" },
  { from: "submitted", to: "withdrawn", actor: "author" },
  { from: "resubmitted", to: "withdrawn", actor: "author" },
  { from: "submitted", to: "revision_requested", actor: "committee" },
  { from: "resubmitted", to: "revision_requested", actor: "committee" },
  { from: "revision_requested", to: "resubmitted", actor: "author" },
  { from: "revision_requested", to: "withdrawn", actor: "author" },
  { from: "submitted", to: "accepted", actor: "committee" },
  { from: "submitted", to: "rejected", actor: "committee" },
  { from: "resubmitted", to: "accepted", actor: "committee" },
  { from: "resubmitted", to: "rejected", actor: "committee" },
  // Only by approving the author's withdrawal request.
  { from: "accepted", to: "withdrawn", actor: "committee" },
];

export function canTransition(
  from: StoredAbstractStatus,
  to: AbstractStatus,
  actor: WorkflowActor,
): boolean {
  const current = normalizeStatus(from);
  return ABSTRACT_TRANSITIONS.some(
    (rule) => rule.from === current && rule.to === to && rule.actor === actor,
  );
}

export function assertTransition(
  from: StoredAbstractStatus,
  to: AbstractStatus,
  actor: WorkflowActor,
): void {
  if (!canTransition(from, to, actor)) {
    throw new Error(
      `This abstract can't move from ${STATUS_WORDS[normalizeStatus(from)]} to ${STATUS_WORDS[to]}`,
    );
  }
}

const STATUS_WORDS: Record<AbstractStatus, string> = {
  draft: "draft",
  submitted: "submitted",
  revision_requested: "revision requested",
  resubmitted: "resubmitted",
  accepted: "accepted",
  rejected: "rejected",
  withdrawn: "withdrawn",
};

/** The author may change the content only in these states. */
export function isAuthorEditable(status: StoredAbstractStatus): boolean {
  const current = normalizeStatus(status);
  return current === "draft" || current === "revision_requested";
}

/** Waiting for a committee decision; `resubmitted` is reviewed like `submitted`. */
export function isUnderReview(status: StoredAbstractStatus): boolean {
  const current = normalizeStatus(status);
  return current === "submitted" || current === "resubmitted";
}

/** Locked states in which the author can ask for a correction. */
export function canRequestCorrection(status: StoredAbstractStatus): boolean {
  return isUnderReview(status) || normalizeStatus(status) === "accepted";
}

/** Locked states the committee can correct directly. */
export function canApplyCorrection(status: StoredAbstractStatus): boolean {
  return canRequestCorrection(status);
}

export function canAuthorWithdraw(status: StoredAbstractStatus): boolean {
  return canTransition(status, "withdrawn", "author");
}

export function canRequestWithdrawal(status: StoredAbstractStatus): boolean {
  return normalizeStatus(status) === "accepted";
}

export const CHANGE_REQUEST_TYPE_LABELS: Record<ChangeRequestType, string> = {
  correction: "Correction",
  withdrawal: "Withdrawal",
};

export const CHANGE_REQUEST_STATUS_LABELS: Record<ChangeRequestStatus, string> = {
  open: "Open",
  applied: "Applied",
  revision_requested: "Revision requested",
  approved: "Approved",
  declined: "Declined",
};

export function getChangeRequestTone(
  status: ChangeRequestStatus,
): "green" | "orange" | "red" | "gray" {
  switch (status) {
    case "open":
      return "orange";
    case "applied":
    case "approved":
      return "green";
    case "revision_requested":
      return "orange";
    case "declined":
      return "red";
  }
}

/** Formats a stored UTC timestamp in Thailand time, e.g. "2 December 2026, 14:05 ICT". */
export function formatIct(timestamp: number | undefined): string {
  if (timestamp === undefined) return "-";
  const formatted = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Bangkok",
  }).format(timestamp);
  return `${formatted} ICT`;
}

/** Thailand date only, e.g. "2 December 2026". */
export function formatIctDate(timestamp: number | undefined): string {
  if (timestamp === undefined) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(timestamp);
}
