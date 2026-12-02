/// <reference types="vite/client" />

import resendTest from "@convex-dev/resend/test";
import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { SUBMISSION_CLOSES_AT } from "../lib/abstractWorkflow";
import { api, internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const page = { cursor: null, numItems: 50 };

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
      other: await ctx.db.insert("users", {
        name: "Other",
        email: "other@example.com",
      }),
      committee: await ctx.db.insert("users", {
        name: "Committee",
        email: "committee@example.com",
        role: "academic_staff",
      }),
    };
  });
  return {
    t,
    ids,
    author: t.withIdentity({ subject: ids.author }),
    other: t.withIdentity({ subject: ids.other }),
    committee: t.withIdentity({ subject: ids.committee }),
  };
}

function content(affiliationId: Id<"affiliations">, title = "Sleep and memory") {
  return {
    title,
    researchCategory: "basic_biomedical" as const,
    authorList: [
      {
        name: "Prawich T.",
        affiliationId,
        presenting: true,
        isSubmitter: true,
      },
      {
        name: "Dr Advisor",
        affiliationId,
        presenting: false,
        facultyAdvisor: true,
      },
    ],
    advisor: "",
    advisorAffiliationId: undefined,
    bodyRich: [{ insert: "Background, methods, results and conclusion.\n" }],
    keywords: ["sleep"],
    affiliationDeclared: true,
  };
}

async function submitted(ctx: Awaited<ReturnType<typeof setup>>) {
  const draft = await ctx.author.mutation(
    api.abstracts.createDraft,
    content(ctx.ids.affiliation),
  );
  await ctx.author.mutation(api.abstracts.submitDraft, { abstractId: draft._id });
  return draft._id;
}

async function status(ctx: Awaited<ReturnType<typeof setup>>, id: Id<"abstracts">) {
  return (await ctx.t.run((db) => db.db.get("abstracts", id)))?.status;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("abstract locking", () => {
  test("submission locks content against direct API edits", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    await expect(
      ctx.author.mutation(api.abstracts.updateDraft, {
        abstractId,
        ...content(ctx.ids.affiliation, "Changed"),
      }),
    ).rejects.toThrow("locked");
    await expect(
      ctx.author.mutation(api.abstracts.submitDraft, { abstractId }),
    ).rejects.toThrow();
  });

  test("the submitter is the corresponding author and submission snapshots v1", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    const abstract = await ctx.t.run((db) => db.db.get("abstracts", abstractId));
    expect(abstract?.authorList?.map((author) => author.isSubmitter)).toEqual([
      true,
      false,
    ]);
    expect(abstract?.currentVersion).toBe(1);
    const workflow = await ctx.committee.query(api.abstractWorkflow.getAdminWorkflow, {
      abstractId,
    });
    expect(workflow.versions[0]).toMatchObject({ version: 1, reason: "submission" });
    expect(workflow.versions[0].content.authorList[0]).toMatchObject({
      presenting: true,
      affiliationLabel: "CICM, Thammasat University, Thailand",
    });
    expect(workflow.audit[0]).toMatchObject({
      action: "status_changed",
      fromStatus: "draft",
      toStatus: "submitted",
    });
  });

  test("first submissions close at the deadline", async () => {
    const ctx = await setup();
    const draft = await ctx.author.mutation(
      api.abstracts.createDraft,
      content(ctx.ids.affiliation),
    );
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SUBMISSION_CLOSES_AT);
    await expect(
      ctx.author.mutation(api.abstracts.submitDraft, { abstractId: draft._id }),
    ).rejects.toThrow("Submissions closed");
  });

  test("a revision request unlocks editing after the deadline; resubmitting relocks", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SUBMISSION_CLOSES_AT + 86_400_000);

    await ctx.committee.mutation(api.abstractWorkflow.requestRevision, {
      abstractId,
      note: "Please shorten the title.",
    });
    const mine = await ctx.author.query(api.abstracts.getMineById, { abstractId });
    expect(mine?.abstract.revisionNote).toBe("Please shorten the title.");

    await ctx.author.mutation(api.abstracts.updateDraft, {
      abstractId,
      ...content(ctx.ids.affiliation, "Sleep"),
    });
    const resubmitted = await ctx.author.mutation(api.abstracts.submitDraft, {
      abstractId,
    });
    expect(resubmitted.status).toBe("resubmitted");
    expect(resubmitted.currentVersion).toBe(2);
    await expect(
      ctx.author.mutation(api.abstracts.updateDraft, {
        abstractId,
        ...content(ctx.ids.affiliation, "Again"),
      }),
    ).rejects.toThrow("locked");

    const pending = await ctx.committee.query(api.abstracts.listForReview, {
      status: "pending",
      paginationOpts: page,
    });
    expect(pending.page[0].abstract).toMatchObject({
      _id: abstractId,
      currentVersion: 2,
      presentingNames: ["Prawich T."],
    });
  });

  test("transitions outside the table are refused", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    await ctx.author.mutation(api.abstractWorkflow.withdraw, { abstractId });
    await expect(
      ctx.committee.mutation(api.reviews.decide, {
        abstractId,
        decision: "accepted",
      }),
    ).rejects.toThrow("under review");
    await expect(
      ctx.committee.mutation(api.abstractWorkflow.requestRevision, {
        abstractId,
        note: "Fix it",
      }),
    ).rejects.toThrow("under review");
  });
});

describe("withdrawal", () => {
  test("authors withdraw submitted abstracts and they leave the review queue", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    await expect(
      ctx.other.mutation(api.abstractWorkflow.withdraw, { abstractId }),
    ).rejects.toThrow("Abstract not found");

    await ctx.author.mutation(api.abstractWorkflow.withdraw, {
      abstractId,
      reason: "Duplicate submission",
    });
    const abstract = await ctx.t.run((db) => db.db.get("abstracts", abstractId));
    expect(abstract).toMatchObject({
      status: "withdrawn",
      withdrawnBy: ctx.ids.author,
      withdrawalReason: "Duplicate submission",
    });
    expect(abstract?.withdrawnAt).toBeTypeOf("number");

    const pending = await ctx.committee.query(api.abstracts.listForReview, {
      status: "pending",
      paginationOpts: page,
    });
    expect(pending.page).toHaveLength(0);
    await expect(
      ctx.author.mutation(api.abstractWorkflow.withdraw, { abstractId }),
    ).rejects.toThrow("can't be withdrawn");
  });

  test("accepted abstracts only get a withdrawal request until approved", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    await ctx.committee.mutation(api.reviews.saveDraft, { abstractId, format: "poster" });
    await ctx.committee.mutation(api.reviews.decide, { abstractId, decision: "accepted" });
    await expect(
      ctx.author.mutation(api.abstractWorkflow.withdraw, { abstractId }),
    ).rejects.toThrow("Request withdrawal instead");

    const requestId = await ctx.author.mutation(
      api.abstractWorkflow.requestWithdrawal,
      { abstractId, message: "I can't attend." },
    );
    await expect(
      ctx.author.mutation(api.abstractWorkflow.requestWithdrawal, { abstractId }),
    ).rejects.toThrow("already open");
    expect(await status(ctx, abstractId)).toBe("accepted");

    await ctx.committee.mutation(api.abstractWorkflow.approveWithdrawal, {
      changeRequestId: requestId,
    });
    expect(await status(ctx, abstractId)).toBe("withdrawn");
    const mine = await ctx.author.query(api.abstractWorkflow.listMyChangeRequests, {
      abstractId,
    });
    expect(mine[0]).toMatchObject({ type: "withdrawal", status: "approved" });
  });
});

describe("correction requests", () => {
  test("appear in the admin queue and on the author's page, capped at five open", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    await expect(
      ctx.author.mutation(api.abstractWorkflow.requestCorrection, {
        abstractId,
        message: "x".repeat(1001),
      }),
    ).rejects.toThrow("at most 1000");
    await expect(
      ctx.other.mutation(api.abstractWorkflow.requestCorrection, {
        abstractId,
        message: "Not mine",
      }),
    ).rejects.toThrow("Abstract not found");

    for (let i = 0; i < 5; i++) {
      await ctx.author.mutation(api.abstractWorkflow.requestCorrection, {
        abstractId,
        message: `Fix ${i}`,
      });
    }
    await expect(
      ctx.author.mutation(api.abstractWorkflow.requestCorrection, {
        abstractId,
        message: "One more",
      }),
    ).rejects.toThrow("5 open correction requests");

    const queue = await ctx.committee.query(api.abstractWorkflow.listChangeRequests, {
      status: "open",
      type: "correction",
      paginationOpts: page,
    });
    expect(queue.page).toHaveLength(5);
    expect(queue.page[0].correspondingAuthor.name).toBe("Prawich T.");
    expect(
      await ctx.author.query(api.abstractWorkflow.listMyChangeRequests, { abstractId }),
    ).toHaveLength(5);
    await expect(
      ctx.author.query(api.abstractWorkflow.listChangeRequests, { paginationOpts: page }),
    ).rejects.toThrow("Unauthorized");
  });

  test("applying a correction creates a new version and keeps the presenting rules", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    const requestId = await ctx.author.mutation(
      api.abstractWorkflow.requestCorrection,
      { abstractId, message: "My co-author's name is misspelt." },
    );
    const fixed = content(ctx.ids.affiliation, "Sleep and memory in students");

    await expect(
      ctx.committee.mutation(api.abstractWorkflow.applyCorrection, {
        abstractId,
        changeRequestId: requestId,
        content: {
          ...fixed,
          authorList: fixed.authorList.map((author) => ({
            ...author,
            presenting: true,
          })),
        },
      }),
    ).rejects.toThrow("Faculty advisors can't present");

    const version = await ctx.committee.mutation(
      api.abstractWorkflow.applyCorrection,
      { abstractId, changeRequestId: requestId, content: fixed, response: "Done." },
    );
    expect(version).toBe(2);
    const review = await ctx.committee.query(api.abstracts.getForReview, { abstractId });
    expect(review?.abstract).toMatchObject({
      title: "Sleep and memory in students",
      currentVersion: 2,
      status: "submitted",
    });
    const mine = await ctx.author.query(api.abstractWorkflow.listMyChangeRequests, {
      abstractId,
    });
    expect(mine[0]).toMatchObject({ status: "applied", committeeResponse: "Done." });
  });

  test("requesting a revision from a correction unlocks the abstract", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    const requestId = await ctx.author.mutation(
      api.abstractWorkflow.requestCorrection,
      { abstractId, message: "Add a missing co-author." },
    );
    await ctx.committee.mutation(api.abstractWorkflow.requestRevision, {
      abstractId,
      changeRequestId: requestId,
      note: "Please add them yourself and resubmit.",
    });
    expect(await status(ctx, abstractId)).toBe("revision_requested");
    const [request] = await ctx.author.query(
      api.abstractWorkflow.listMyChangeRequests,
      { abstractId },
    );
    expect(request.status).toBe("revision_requested");

    await expect(
      ctx.committee.mutation(api.abstractWorkflow.declineRequest, {
        changeRequestId: requestId,
        response: "No",
      }),
    ).rejects.toThrow("already been handled");
  });

  test("declining needs a response", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    const requestId = await ctx.author.mutation(
      api.abstractWorkflow.requestCorrection,
      { abstractId, message: "Change the title." },
    );
    await expect(
      ctx.committee.mutation(api.abstractWorkflow.declineRequest, {
        changeRequestId: requestId,
        response: " ",
      }),
    ).rejects.toThrow("response to the author is required");
    await ctx.committee.mutation(api.abstractWorkflow.declineRequest, {
      changeRequestId: requestId,
      response: "Titles can't change after submission.",
    });
    const workflow = await ctx.committee.query(api.abstractWorkflow.getAdminWorkflow, {
      abstractId,
    });
    expect(workflow.audit.map((entry) => entry.action)).toContain(
      "change_request_declined",
    );
  });
});

describe("migration", () => {
  test("renames selected to accepted and snapshots a baseline version", async () => {
    const ctx = await setup();
    const abstractId = await ctx.t.run((db) =>
      db.db.insert("abstracts", {
        ownerId: ctx.ids.author,
        code: "123456",
        title: "Legacy",
        body: "Body",
        keywords: [],
        affiliationDeclared: true,
        status: "selected",
        updatedAt: 0,
      }),
    );
    await ctx.t.mutation(internal.abstractWorkflow.migrateAbstracts, { cursor: null });
    const abstract = await ctx.t.run((db) => db.db.get("abstracts", abstractId));
    expect(abstract).toMatchObject({ status: "accepted", currentVersion: 1 });
  });
});

describe("review drafts and decisions", () => {
  test("drafts autosave, decisions move abstracts between queue tabs", async () => {
    const ctx = await setup();
    const abstractId = await submitted(ctx);
    const tab = async (name: "pending" | "sent_back" | "decided") =>
      (await ctx.committee.query(api.reviews.queue, { tab: name })).map((i) => i._id);

    expect(await tab("pending")).toEqual([abstractId]);
    await expect(
      ctx.committee.mutation(api.reviews.saveDraft, { abstractId, scores: { quality: 6 } }),
    ).rejects.toThrow("1 to 5");
    await expect(
      ctx.committee.mutation(api.reviews.decide, { abstractId, decision: "sent_back" }),
    ).rejects.toThrow("Write feedback");

    await ctx.committee.mutation(api.reviews.saveDraft, {
      abstractId,
      scores: { quality: 4, originality: 3 },
      feedback: "Clarify the sample size.",
    });
    await ctx.committee.mutation(api.reviews.decide, { abstractId, decision: "sent_back" });
    expect(await tab("sent_back")).toEqual([abstractId]);
    const mine = await ctx.author.query(api.abstracts.getMineById, { abstractId });
    expect(mine?.abstract.revisionNote).toBe("Clarify the sample size.");

    // Resubmission returns it to Pending with the earlier review kept.
    await ctx.author.mutation(api.abstracts.submitDraft, { abstractId });
    expect(await tab("pending")).toEqual([abstractId]);
    const review = await ctx.committee.query(api.abstracts.getForReview, { abstractId });
    expect(review?.abstract.reviewScores).toEqual({ quality: 4, originality: 3 });

    await ctx.committee.mutation(api.reviews.decide, { abstractId, decision: "rejected" });
    expect(await tab("decided")).toEqual([abstractId]);
    expect(await ctx.committee.query(api.reviews.queueCounts, {})).toEqual({
      pending: 0,
      sent_back: 0,
      decided: 1,
    });
    await expect(
      ctx.committee.mutation(api.reviews.saveDraft, { abstractId, privateNotes: "x" }),
    ).rejects.toThrow("read-only");
    await expect(
      ctx.author.query(api.reviews.queue, { tab: "pending" }),
    ).rejects.toThrow("Unauthorized");
  });
});
