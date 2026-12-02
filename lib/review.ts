import { ABSTRACT_WORD_LIMIT, countWords } from "./richText";
import { getAbstractProblems, MAX_ABSTRACT_KEYWORDS } from "./abstractForm";

/** The five judging criteria from section 3.4 of the Academic Guidelines. */
export const REVIEW_CRITERIA = [
  { key: "quality", label: "Scientific quality" },
  { key: "originality", label: "Originality" },
  { key: "significance", label: "Significance" },
  { key: "clarity", label: "Clarity" },
  { key: "validity", label: "Validity of findings" },
] as const;

export type ReviewCriterion = (typeof REVIEW_CRITERIA)[number]["key"];
export type ReviewScores = Partial<Record<ReviewCriterion, number>>;

/** Scores run 1–5, equal weight (open question for the committee). */
export const MAX_CRITERION_SCORE = 5;
export const MAX_REVIEW_TEXT_LENGTH = 5000;

export function isValidScore(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= MAX_CRITERION_SCORE;
}

export function scoreTotal(scores: ReviewScores | undefined): number | null {
  const values = Object.values(scores ?? {}).filter(
    (value): value is number => typeof value === "number",
  );
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0);
}

export const REVIEW_TABS = ["pending", "sent_back", "decided"] as const;
export type ReviewTab = (typeof REVIEW_TABS)[number];

export const REVIEW_TAB_LABELS: Record<ReviewTab, string> = {
  pending: "Pending",
  sent_back: "Sent back",
  decided: "Decided",
};

export type ReviewDecision = "accepted" | "sent_back" | "rejected";

type CheckInput = Parameters<typeof getAbstractProblems>[0];

/**
 * Automatic checks of what the submission form captures (no ethics field, so
 * no ethics check). Returns a one-line summary of the values and any failures.
 */
export function reviewChecks(abstract: CheckInput): {
  summary: string;
  failures: string[];
} {
  const words = countWords(abstract.bodyText);
  const problems = getAbstractProblems(abstract).map((problem) => problem.message);
  return {
    summary: [
      `Word count ${words} / ${ABSTRACT_WORD_LIMIT}`,
      `Keywords ${abstract.keywords.length} of 1–${MAX_ABSTRACT_KEYWORDS}`,
      `Sections ${problems.some((p) => !p.startsWith("Confirm")) ? "incomplete" : "complete"}`,
      `Declaration ${abstract.affiliationDeclared ? "confirmed" : "missing"}`,
    ].join(" · "),
    failures: problems,
  };
}
