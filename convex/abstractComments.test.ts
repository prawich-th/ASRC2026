/// <reference types="vite/client" />

import resendTest from "@convex-dev/resend/test";
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { resolveAnchor } from "../lib/abstractComments";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const BODY = "Background, methods, results and conclusion.\n";
const METHODS = { start: 12, end: 19, quote: "methods" };

async function setup() {
  const t = convexTest(schema, modules);
  resendTest.register(t);
  const ids = await t.run(async (ctx) => {
    const affiliation = await ctx.db.insert("affiliations", {
      university: "Thammasat University",
      faculty: "CICM",
      country: "Thailand",
      status: "verified",
      normalizedKey: "|cicm|thammasat university|||thailand",
      updatedAt: 0,
    });
    return {
      affiliation,
      author: await ctx.db.insert("users", {
        firstName: "Prawich",
        lastName: "T.",
        email: "delivered+author@resend.dev",
      }),
      committee: await ctx.db.insert("users", {
        name: "Committee",
        email: "committee@example.com",
        role: "academic_staff" as const,
      }),
      colleague: await ctx.db.insert("users", {
        name: "Colleague",
        email: "colleague@example.com",
        role: "academic_staff" as const,
      }),
    };
  });
  const author = t.withIdentity({ subject: ids.author });
  const draft = await author.mutation(api.abstracts.createDraft, {
    title: "Sleep and memory",
    researchCategory: "basic_biomedical",
    authorList: [
      {
        name: "Prawich T.",
        affiliationId: ids.affiliation,
        presenting: true,
        isSubmitter: true,
      },
    ],
    advisor: "",
    advisorAffiliationId: undefined,
    bodyRich: [{ insert: BODY }],
    keywords: ["sleep"],
    affiliationDeclared: true,
  });
  await author.mutation(api.abstracts.submitDraft, { abstractId: draft._id });
  return {
    t,
    abstractId: draft._id,
    author,
    committee: t.withIdentity({ subject: ids.committee }),
    colleague: t.withIdentity({ subject: ids.colleague }),
  };
}

describe("highlight comments", () => {
  test("anchor to the body text and stay with the committee until a decision", async () => {
    const { abstractId, author, committee, colleague } = await setup();
    await expect(
      committee.mutation(api.abstractComments.create, {
        abstractId,
        ...METHODS,
        quote: "results",
        text: "Wrong quote",
        visibility: "private",
      }),
    ).rejects.toThrow("Select some");
    await expect(
      author.mutation(api.abstractComments.create, {
        abstractId,
        ...METHODS,
        text: "Self-review",
        visibility: "feedback",
      }),
    ).rejects.toThrow("Unauthorized");

    const feedbackId = await committee.mutation(api.abstractComments.create, {
      abstractId,
      ...METHODS,
      text: "Say which test you used.",
      visibility: "feedback",
    });
    await committee.mutation(api.abstractComments.create, {
      abstractId,
      start: 21,
      end: 28,
      quote: "results",
      text: "Looks fabricated?",
      visibility: "private",
    });

    expect(await author.query(api.abstractComments.listForAuthor, { abstractId })).toEqual([]);
    const listed = await colleague.query(api.abstractComments.listForReview, { abstractId });
    expect(listed.map((comment) => [comment.visibility, comment.mine])).toEqual([
      ["feedback", false],
      ["private", false],
    ]);
    await expect(
      colleague.mutation(api.abstractComments.remove, { commentId: feedbackId }),
    ).rejects.toThrow("your own");

    // A feedback comment is enough to send the abstract back.
    await committee.mutation(api.reviews.decide, { abstractId, decision: "sent_back" });
    const sent = await author.query(api.abstractComments.listForAuthor, { abstractId });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ quote: "methods", text: "Say which test you used." });
    expect(sent[0]).not.toHaveProperty("authorId");

    await expect(
      committee.mutation(api.abstractComments.update, {
        commentId: feedbackId,
        text: "Changed",
      }),
    ).rejects.toThrow();
  });

  test("private comments alone don't count as feedback", async () => {
    const { abstractId, committee } = await setup();
    await committee.mutation(api.abstractComments.create, {
      abstractId,
      ...METHODS,
      text: "Note to self",
      visibility: "private",
    });
    await expect(
      committee.mutation(api.reviews.decide, { abstractId, decision: "rejected" }),
    ).rejects.toThrow("Write feedback");
  });

  test("edits and deletes own unsent comments", async () => {
    const { abstractId, committee } = await setup();
    const commentId = await committee.mutation(api.abstractComments.create, {
      abstractId,
      ...METHODS,
      text: "First",
      visibility: "private",
    });
    await committee.mutation(api.abstractComments.update, {
      commentId,
      text: "Second",
      visibility: "feedback",
    });
    let listed = await committee.query(api.abstractComments.listForReview, { abstractId });
    expect(listed[0]).toMatchObject({ text: "Second", visibility: "feedback", mine: true });
    await committee.mutation(api.abstractComments.remove, { commentId });
    listed = await committee.query(api.abstractComments.listForReview, { abstractId });
    expect(listed).toEqual([]);
  });
});

describe("resolveAnchor", () => {
  test("keeps matching offsets, finds a moved quote, drops a removed one", () => {
    expect(resolveAnchor(BODY, METHODS)).toEqual({ start: 12, end: 19 });
    expect(resolveAnchor(`New intro. ${BODY}`, METHODS)).toEqual({ start: 23, end: 30 });
    expect(resolveAnchor("Background only.", METHODS)).toBeNull();
  });
});
