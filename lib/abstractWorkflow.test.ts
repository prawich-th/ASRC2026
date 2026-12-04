import { describe, expect, test } from "vitest";
import { diffTokens, diffVersions } from "./abstractDiff";
import {
  canTransition,
  formatIct,
  isAuthorEditable,
  isBeforeSubmissionDeadline,
  SUBMISSION_CLOSES_AT,
} from "./abstractWorkflow";
import {
  formatAuthorsPlain,
  getPresentingProblems,
  presentingNames,
} from "./authorRoles";
import { ABSTRACT_STATUSES } from "./formOptions";

describe("status transitions", () => {
  test("only the listed transitions are allowed", () => {
    const allowed: string[] = [];
    for (const from of ABSTRACT_STATUSES) {
      for (const to of ABSTRACT_STATUSES) {
        for (const actor of ["author", "committee"] as const) {
          if (canTransition(from, to, actor)) allowed.push(`${from}>${to}:${actor}`);
        }
      }
    }
    expect(allowed.sort()).toEqual(
      [
        "draft>submitted:author",
        "submitted>withdrawn:author",
        "resubmitted>withdrawn:author",
        "submitted>revision_requested:committee",
        "resubmitted>revision_requested:committee",
        "revision_requested>resubmitted:author",
        "revision_requested>withdrawn:author",
        "submitted>accepted:committee",
        "submitted>rejected:committee",
        "resubmitted>accepted:committee",
        "resubmitted>rejected:committee",
        "accepted>withdrawn:committee",
      ].sort(),
    );
  });

  test("legacy selected behaves as accepted", () => {
    expect(canTransition("selected", "withdrawn", "committee")).toBe(true);
    expect(canTransition("selected", "withdrawn", "author")).toBe(false);
  });

  test("only drafts and revision requests are editable", () => {
    expect(ABSTRACT_STATUSES.filter(isAuthorEditable)).toEqual([
      "draft",
      "revision_requested",
    ]);
  });

  test("the deadline is 31 January 2027 23:59 ICT", () => {
    expect(isBeforeSubmissionDeadline(SUBMISSION_CLOSES_AT - 1)).toBe(true);
    expect(isBeforeSubmissionDeadline(SUBMISSION_CLOSES_AT)).toBe(false);
    expect(formatIct(SUBMISSION_CLOSES_AT - 60_000)).toBe(
      "31 January 2027 at 23:59 ICT",
    );
  });
});

describe("author roles", () => {
  const authors = [
    { name: "Prawich T.", presenting: true, isSubmitter: true },
    { name: "Somchai J.", presenting: false },
    { name: "Dr Advisor", presenting: false, facultyAdvisor: true },
  ];

  test("plain-text lines use * † ‡ in fixed order with a legend of present roles", () => {
    expect(formatAuthorsPlain(authors)).toEqual({
      line: "Prawich T.*†, Somchai J., Dr Advisor‡",
      legend: ["* Corresponding author", "† Presenting author", "‡ Faculty advisor"],
    });
    expect(
      formatAuthorsPlain([{ name: "Solo", presenting: false }]).legend,
    ).toEqual([]);
  });

  test("finds the submitter by profile name when no row is marked", () => {
    expect(
      formatAuthorsPlain(
        [
          { name: "A", presenting: false },
          { name: "prawich  t.", presenting: true },
        ],
        { firstName: "Prawich", lastName: "T." },
      ).line,
    ).toBe("A, prawich  t.*†");
  });

  test("presenting rules", () => {
    expect(getPresentingProblems(authors)).toEqual([]);
    expect(getPresentingProblems([{ name: "A", presenting: false }])).toEqual([
      "Select at least one presenting author.",
    ]);
    expect(
      getPresentingProblems([{ name: "A", presenting: true, facultyAdvisor: true }]),
    ).toContain("Faculty advisors can't present.");
    expect(presentingNames(authors)).toEqual(["Prawich T."]);
  });
});

describe("version diff", () => {
  test("word diff marks additions and removals", () => {
    expect(diffTokens(["a", "b", "c"], ["a", "x", "c"])).toEqual([
      { kind: "same", text: "a" },
      { kind: "removed", text: "b" },
      { kind: "added", text: "x" },
      { kind: "same", text: "c" },
    ]);
  });

  test("reports only changed fields, including presenting flags", () => {
    const base = {
      title: "Sleep",
      authorList: [{ name: "A", presenting: true }],
      body: "one two",
      keywords: ["k"],
    };
    const changes = diffVersions(base, {
      ...base,
      authorList: [{ name: "A", presenting: false }],
    });
    expect(changes.map((change) => change.field)).toEqual(["Authors"]);
  });
});
