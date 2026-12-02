import { describe, expect, test } from "vitest";
import {
  verificationEmail,
  abstractDecisionEmail,
  abstractSubmissionEmail,
  abstractWithdrawnEmail,
  changeRequestOutcomeEmail,
  revisionRequestedEmail,
  announcementEmail,
  keyDateEmail,
} from "./lib/emailTemplates";

describe("conference email templates", () => {
  test("renders branded announcements and escapes user-authored content", () => {
    const email = announcementEmail({
      title: "Deadline <extended>",
      summary: "Submit by Friday & review the guidance.",
      body: "## Full article\n\nThis is **important** & complete.",
      url: "https://example.com/announcements/deadline",
    });

    expect(email.subject).toContain("Deadline <extended>");
    expect(email.html).toContain("ASRC 2027");
    expect(email.html).toContain("Deadline &lt;extended&gt;");
    expect(email.html).toContain("Friday &amp; review");
    expect(email.html).toContain(
      "https://cicmasrc.org/asrc.png",
    );
    expect(email.html).toContain("Full article");
    expect(email.html).toContain("<strong>important</strong>");
    expect(email.html).toContain("&amp; complete.");
    expect(email.text).toContain("This is **important** & complete.");
    expect(email.text).toContain(
      "https://example.com/announcements/deadline",
    );
  });

  test("shows previous and new values for changed key dates", () => {
    const email = keyDateEmail({
      title: "Abstract deadline",
      displayDate: "8 October 2026",
      previousTitle: "Submission deadline",
      previousDisplayDate: "1 October 2026",
      url: "https://example.com",
    });

    expect(email.html).toContain("Previous event");
    expect(email.html).toContain("Submission deadline");
    expect(email.html).toContain("Previous date");
    expect(email.html).toContain("8 October 2026");
  });

  test("distinguishes initial submission and resubmission receipts", () => {
    const initial = abstractSubmissionEmail({
      title: "A Study",
      submissionId: "482917",
      submittedAt: Date.UTC(2026, 7, 23),
      resubmission: false,
      url: "https://example.com/abstracts/abstract-1",
    });
    const revised = abstractSubmissionEmail({
      title: "A Study",
      submissionId: "482917",
      submittedAt: Date.UTC(2026, 7, 24),
      resubmission: true,
      url: "https://example.com/abstracts/abstract-1",
    });

    expect(initial.subject).toContain("abstract has been received");
    expect(initial.html).toContain("482917");
    expect(initial.text).toContain("Submission ID: 482917");
    expect(revised.subject).toContain("revised abstract has been received");
    expect(revised.html).toContain("Resubmission received");
  });

  test.each([
    ["accepted", "has been accepted"],
    ["rejected", "decision has been made"],
  ] as const)("renders the %s decision", (decision, expected) => {
    const email = abstractDecisionEmail({
      decision,
      title: "A Study",
      submissionId: "482917",
      feedback: "Clarify <methods> & results.",
      url: "https://example.com/abstracts/abstract-1",
    });

    expect(email.subject).toContain(expected);
    expect(email.html).toContain("482917");
    expect(email.html).toContain("Clarify &lt;methods&gt; &amp; results.");
    expect(email.text).toContain("Reviewer feedback");
  });

  test("renders the verification code without an action button", () => {
    const email = verificationEmail({ token: "12345678" });

    expect(email.subject).toBe("Verify your ASRC 2027 account");
    expect(email.html).toContain("12345678");
    expect(email.html).toContain("15 minutes");
    expect(email.html).toContain("https://cicmasrc.org/email/ring-green.png");
    expect(email.text).toContain("12345678");
  });

  test("states the presentation type on accepted abstracts", () => {
    const email = abstractDecisionEmail({
      decision: "accepted",
      title: "A Study",
      submissionId: "482917",
      category: "poster",
      url: "https://example.com/abstracts/abstract-1",
    });

    expect(email.html).toContain("Poster presentation");
    expect(email.html).toContain("for poster presentation at ASRC 2027");
    expect(email.text).toContain("Presentation: Poster presentation");
  });

  test("abstract workflow emails carry the author role glyphs and legend", () => {
    const authors = {
      line: "Prawich T.✉†, Dr Advisor‡",
      legend: ["✉ Corresponding author", "† Presenting author", "‡ Faculty advisor"],
    };
    const base = {
      title: "A Study",
      submissionId: "482917",
      url: "https://example.com/abstracts/abstract-1",
      authors,
    };
    const withdrawn = abstractWithdrawnEmail({
      ...base,
      byCommittee: false,
      withdrawnAt: Date.UTC(2026, 11, 2),
      reason: "Duplicate",
    });
    expect(withdrawn.text).toContain("Authors: Prawich T.✉†, Dr Advisor‡");
    expect(withdrawn.text).toContain("‡ Faculty advisor");
    expect(withdrawn.html).toContain("Prawich T.✉\uFE0E†");
    expect(withdrawn.html).toContain("Your reason");

    const revision = revisionRequestedEmail({ ...base, note: "Fix <title>" });
    expect(revision.html).toContain("Fix &lt;title&gt;");
    expect(revision.text).toContain("Committee note:\nFix <title>");

    const declined = changeRequestOutcomeEmail({
      ...base,
      outcome: "correction_declined",
      response: "Not possible",
    });
    expect(declined.subject).toContain("declined");
    expect(declined.text).toContain("Committee response:\nNot possible");
  });
});
