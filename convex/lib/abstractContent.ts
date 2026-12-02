import { Infer, v } from "convex/values";
import {
  formatResearchCategory,
  MAX_ABSTRACT_AUTHORS,
  MAX_ABSTRACT_KEYWORDS,
  MAX_ABSTRACT_TITLE_LENGTH,
  MAX_RESEARCH_CATEGORY_OTHER_LENGTH,
  normalizeKeywords,
} from "../../lib/abstractForm";
import { formatAffiliation } from "../../lib/affiliation";
import { findSubmitterIndex } from "../../lib/authorRoles";
import {
  ABSTRACT_DRAFT_WORD_CEILING,
  ABSTRACT_WORD_LIMIT,
  countWords,
  RICH_TEXT_MAX_OPS,
  richTextToPlainText,
  sanitizeRichTextOps,
} from "../../lib/richText";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";
import {
  abstractAuthorValidator,
  abstractResearchCategoryValidator,
  richTextOpValidator,
  versionContentValidator,
} from "./abstract";
import { requireAffiliation, resolveAffiliation } from "./affiliation";

/** Editable abstract content, as the editor and admin corrections send it. */
export const draftValidator = v.object({
  title: v.string(),
  researchCategory: v.optional(abstractResearchCategoryValidator),
  researchCategoryOther: v.optional(v.string()),
  authorList: v.array(abstractAuthorValidator),
  advisor: v.string(),
  advisorAffiliationId: v.optional(v.id("affiliations")),
  bodyRich: v.array(richTextOpValidator),
  keywords: v.array(v.string()),
  affiliationDeclared: v.boolean(),
});
export type DraftArgs = Infer<typeof draftValidator>;

/**
 * Validates and normalizes editor input. Incomplete drafts are allowed, but
 * a faculty advisor can never be a presenting author. `owner` is the
 * submitter, used to find their own row (the corresponding author).
 */
export async function normalizeDraft(
  ctx: MutationCtx,
  args: DraftArgs,
  owner: Doc<"users">,
) {
  const title = args.title.replace(/\s+/g, " ").trim();
  if (title.length > MAX_ABSTRACT_TITLE_LENGTH) {
    throw new Error(
      `The title must be at most ${MAX_ABSTRACT_TITLE_LENGTH} characters`,
    );
  }

  const researchCategory = args.researchCategory;
  const researchCategoryOther =
    researchCategory === "other"
      ? args.researchCategoryOther?.replace(/\s+/g, " ").trim() || undefined
      : undefined;
  if ((researchCategoryOther?.length ?? 0) > MAX_RESEARCH_CATEGORY_OTHER_LENGTH) {
    throw new Error(
      `The research category must be at most ${MAX_RESEARCH_CATEGORY_OTHER_LENGTH} characters`,
    );
  }

  const rows = args.authorList.filter(
    (author) => author.name.trim() || author.affiliationId,
  );
  if (rows.length > MAX_ABSTRACT_AUTHORS) {
    throw new Error(`An abstract can list at most ${MAX_ABSTRACT_AUTHORS} authors`);
  }
  const authorList = [];
  for (const author of rows) {
    const name = author.name.replace(/\s+/g, " ").trim();
    if (name.length > 200) {
      throw new Error("Author names must be at most 200 characters");
    }
    const facultyAdvisor = author.facultyAdvisor ?? false;
    if (facultyAdvisor && author.presenting) {
      throw new Error(
        "Faculty advisors can't present. Choose an eligible student as the presenting author",
      );
    }
    authorList.push({
      name,
      affiliationId: author.affiliationId
        ? (await requireAffiliation(ctx, author.affiliationId))._id
        : undefined,
      presenting: author.presenting,
      facultyAdvisor,
      isSubmitter: author.isSubmitter === true,
    });
  }
  // Exactly one row (or none, if the submitter is not listed) is the submitter.
  const submitterIndex = findSubmitterIndex(authorList, owner);
  authorList.forEach((author, index) => {
    author.isSubmitter = index === submitterIndex;
  });

  const advisor = args.advisor.replace(/\s+/g, " ").trim();
  if (advisor.length > 200) {
    throw new Error("The advisor name must be at most 200 characters");
  }
  const advisorAffiliationId = args.advisorAffiliationId
    ? (await requireAffiliation(ctx, args.advisorAffiliationId))._id
    : undefined;

  const bodyRich = sanitizeRichTextOps(args.bodyRich);
  if (bodyRich.length > RICH_TEXT_MAX_OPS) {
    throw new Error("The abstract has too much formatting to save");
  }
  const body = richTextToPlainText(bodyRich);
  if (countWords(body) > ABSTRACT_DRAFT_WORD_CEILING) {
    throw new Error(`The abstract is far over the ${ABSTRACT_WORD_LIMIT}-word limit`);
  }

  const keywords = normalizeKeywords(args.keywords);
  if (keywords.length > MAX_ABSTRACT_KEYWORDS) {
    throw new Error(`Use at most ${MAX_ABSTRACT_KEYWORDS} keywords`);
  }
  if (keywords.some((keyword) => keyword.length > 60)) {
    throw new Error("Keywords must be at most 60 characters each");
  }

  return {
    title,
    researchCategory,
    researchCategoryOther,
    authorList,
    advisor,
    advisorAffiliationId,
    bodyRich,
    body,
    keywords,
    affiliationDeclared: args.affiliationDeclared,
  };
}

/** Rebuilds the denormalized text the staff search index matches against. */
export async function refreshSearchText(
  ctx: MutationCtx,
  abstractId: Id<"abstracts">,
) {
  const abstract = await ctx.db.get("abstracts", abstractId);
  if (!abstract) {
    return;
  }
  const owner = await ctx.db.get("users", abstract.ownerId);
  const affiliationIds = new Set(
    [
      ...(abstract.authorList ?? []).map((author) => author.affiliationId),
      abstract.advisorAffiliationId,
    ].filter((id): id is Id<"affiliations"> => id !== undefined),
  );
  const affiliations = await Promise.all(
    [...affiliationIds].map((id) => resolveAffiliation(ctx, id)),
  );
  const searchText = [
    abstract.code,
    abstract.title,
    formatResearchCategory(abstract.researchCategory, abstract.researchCategoryOther),
    ...abstract.keywords,
    ...(abstract.authorList ?? []).map((author) => author.name),
    abstract.advisor,
    abstract.authors,
    abstract.affiliation,
    ...affiliations.map((affiliation) => formatAffiliation(affiliation)),
    owner?.name,
    owner?.email,
    owner?.institution,
  ]
    .map((value) => value?.replace(/\s+/g, " ").trim())
    .filter((value): value is string => Boolean(value))
    .join(" ");
  if (searchText !== abstract.searchText) {
    await ctx.db.patch("abstracts", abstract._id, { searchText });
  }
}

/**
 * Rewrites affiliation references to their surviving (post-merge) records
 * and returns the referenced affiliations for display.
 */
export async function withAffiliations(
  ctx: QueryCtx,
  abstract: Doc<"abstracts">,
): Promise<{ abstract: Doc<"abstracts">; affiliations: Doc<"affiliations">[] }> {
  const resolved = new Map<Id<"affiliations">, Doc<"affiliations"> | null>();
  async function resolve(id: Id<"affiliations"> | undefined) {
    if (!id) return undefined;
    if (!resolved.has(id)) {
      resolved.set(id, await resolveAffiliation(ctx, id));
    }
    return resolved.get(id)?._id;
  }

  const authorList = abstract.authorList
    ? await Promise.all(
        abstract.authorList.map(async (author) => ({
          ...author,
          affiliationId: await resolve(author.affiliationId),
        })),
      )
    : undefined;
  const advisorAffiliationId = await resolve(abstract.advisorAffiliationId);

  const affiliations = new Map<Id<"affiliations">, Doc<"affiliations">>();
  for (const affiliation of resolved.values()) {
    if (affiliation) affiliations.set(affiliation._id, affiliation);
  }
  return {
    abstract: { ...abstract, authorList, advisorAffiliationId },
    affiliations: [...affiliations.values()],
  };
}

/** The abstract's current content, frozen with affiliation labels resolved. */
export async function buildVersionContent(
  ctx: QueryCtx,
  abstract: Doc<"abstracts">,
): Promise<Infer<typeof versionContentValidator>> {
  async function label(id: Id<"affiliations"> | undefined) {
    if (!id) return undefined;
    return formatAffiliation(await resolveAffiliation(ctx, id)) || undefined;
  }
  return {
    title: abstract.title,
    researchCategory: abstract.researchCategory,
    researchCategoryOther: abstract.researchCategoryOther,
    studyType: abstract.studyType,
    studyTypeOther: abstract.studyTypeOther,
    authorList: await Promise.all(
      (abstract.authorList ?? []).map(async (author) => ({
        name: author.name,
        affiliationId: author.affiliationId,
        affiliationLabel: await label(author.affiliationId),
        presenting: author.presenting,
        facultyAdvisor: author.facultyAdvisor ?? false,
        isSubmitter: author.isSubmitter ?? false,
      })),
    ),
    advisor: abstract.advisor || undefined,
    advisorAffiliationLabel: await label(abstract.advisorAffiliationId),
    bodyRich: abstract.bodyRich,
    body: abstract.body,
    keywords: abstract.keywords,
    authors: abstract.authors,
    affiliation: abstract.affiliation,
  };
}
