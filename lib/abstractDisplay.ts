import { formatAffiliation } from "./affiliation";
import {
  AbstractStatus,
  normalizeStatus,
  StoredAbstractStatus,
} from "./abstractWorkflow";

export type { AbstractStatus, StoredAbstractStatus };

export function getAbstractStatusLabel(status: StoredAbstractStatus): string {
  switch (normalizeStatus(status)) {
    case "draft":
      return "Draft";
    case "submitted":
      return "Submitted";
    case "revision_requested":
      return "Revision requested";
    case "resubmitted":
      return "Resubmitted";
    case "accepted":
      return "Accepted";
    case "rejected":
      return "Not accepted";
    case "withdrawn":
      return "Withdrawn";
  }
}

/** Badge variants from the design system: success, pending, danger, neutral. */
export function getAbstractStatusTone(
  status: StoredAbstractStatus,
): "red" | "green" | "orange" | "gray" {
  switch (normalizeStatus(status)) {
    case "accepted":
      return "green";
    case "submitted":
    case "resubmitted":
    case "revision_requested":
      return "orange";
    case "rejected":
    case "withdrawn":
      return "red";
    case "draft":
      return "gray";
  }
}

export function getAbstractStatusMessage(status: StoredAbstractStatus): string {
  switch (normalizeStatus(status)) {
    case "draft":
      return "This abstract is saved as a draft. Submit it when you are ready for the scientific committee to review it.";
    case "submitted":
      return "Your abstract has been submitted and is locked while the scientific committee reviews it. You can withdraw it, or request a correction for small fixes.";
    case "resubmitted":
      return "Your revised abstract has been resubmitted and is locked again while the scientific committee reviews it.";
    case "revision_requested":
      return "The committee has asked for a revision. Your abstract is unlocked: edit it, then resubmit it.";
    case "accepted":
      return "Congratulations. The scientific committee has accepted your abstract for presentation. Please watch this page and your email for further instructions.";
    case "rejected":
      return "The scientific committee has completed its review. Unfortunately, your abstract was not accepted for presentation this year. Thank you for submitting to ASRC.";
    case "withdrawn":
      return "This abstract has been withdrawn and is no longer under review. A withdrawn abstract can't be restored.";
  }
}

export function getCategoryLabel(category?: string): string {
  if (category === "oral") {
    return "Oral presentation";
  }
  if (category === "poster") {
    return "Poster presentation";
  }
  return category || "To be assigned";
}

type CreditAffiliation = Parameters<typeof formatAffiliation>[0] & {
  _id: string;
};

export type AuthorCredits = {
  authors: Array<{ name: string; number?: number; presenting: boolean }>;
  advisor?: { name: string; number?: number };
  affiliations: Array<{ number: number; label: string }>;
};

/** Numbers affiliations in order of first appearance, as printed in proceedings. */
export function buildAuthorCredits(
  authorList: ReadonlyArray<{
    name: string;
    affiliationId?: string;
    presenting: boolean;
  }>,
  advisor: { name: string; affiliationId?: string } | undefined,
  affiliations: ReadonlyArray<CreditAffiliation>,
): AuthorCredits {
  const byId = new Map(affiliations.map((item) => [item._id, item]));
  const numbers = new Map<string, number>();
  const listed: AuthorCredits["affiliations"] = [];

  function numberFor(affiliationId: string | undefined) {
    const affiliation = affiliationId ? byId.get(affiliationId) : undefined;
    if (!affiliation) return undefined;
    let number = numbers.get(affiliation._id);
    if (number === undefined) {
      number = listed.length + 1;
      numbers.set(affiliation._id, number);
      listed.push({ number, label: formatAffiliation(affiliation) });
    }
    return number;
  }

  const authors = authorList.map((author) => ({
    name: author.name,
    number: numberFor(author.affiliationId),
    presenting: author.presenting,
  }));
  const advisorCredit = advisor?.name
    ? { name: advisor.name, number: numberFor(advisor.affiliationId) }
    : undefined;
  return { authors, advisor: advisorCredit, affiliations: listed };
}
