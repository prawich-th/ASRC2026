import { Doc, Id } from "@/convex/_generated/dataModel";
import { buildAuthorCredits } from "@/lib/abstractDisplay";
import {
  AbstractResearchCategory,
  formatResearchCategory,
} from "@/lib/abstractForm";
import {
  AuthorRole,
  authorRoleList,
  rolesPresent,
  SubmitterIdentity,
} from "@/lib/authorRoles";
import {
  ABSTRACT_WORD_LIMIT,
  countWords,
  plainTextToRichText,
  RichTextOp,
} from "@/lib/richText";
import { Fragment, Ref } from "react";
import styles from "./abstract-editor.module.scss";
import { AuthorRoleLegend, AuthorRoleMarks } from "./author-role-marks";
import RichTextView, { TextHighlight } from "./rich-text-view";

export type PreviewAbstract = {
  title: string;
  researchCategory?: AbstractResearchCategory;
  researchCategoryOther?: string;
  authorList?: ReadonlyArray<{
    name: string;
    affiliationId?: Id<"affiliations">;
    presenting: boolean;
    facultyAdvisor?: boolean;
    isSubmitter?: boolean;
  }>;
  advisor?: string;
  advisorAffiliationId?: Id<"affiliations">;
  bodyRich?: ReadonlyArray<RichTextOp>;
  body: string;
  keywords: ReadonlyArray<string>;
  /** Legacy free-text fields from submissions made before the editor. */
  authors?: string;
  affiliation?: string;
};

/**
 * Shows an abstract the way it will appear in the conference proceedings: a
 * white sheet whatever ground it sits on, with left-aligned body text.
 */
export default function AbstractPreview({
  abstract,
  affiliations,
  showWordCount = false,
  submitter,
  fill = false,
  highlights,
  activeHighlight,
  onHighlightClick,
  bodyRef,
}: {
  abstract: PreviewAbstract;
  affiliations: ReadonlyArray<Doc<"affiliations">>;
  showWordCount?: boolean;
  /** The uploader, who is always the corresponding author (*). */
  submitter?: SubmitterIdentity;
  /** Fill the column instead of the centred 820px sheet. */
  fill?: boolean;
  /** Comment highlights on the body (see lib/abstractComments.ts). */
  highlights?: ReadonlyArray<TextHighlight>;
  activeHighlight?: string | null;
  onHighlightClick?: (ids: string[]) => void;
  /** The body element, for mapping a text selection to offsets. */
  bodyRef?: Ref<HTMLDivElement>;
}) {
  const hasStructuredAuthors = (abstract.authorList?.length ?? 0) > 0;
  const credits = buildAuthorCredits(
    abstract.authorList ?? [],
    abstract.advisor
      ? { name: abstract.advisor, affiliationId: abstract.advisorAffiliationId }
      : undefined,
    affiliations,
  );
  const ops = abstract.bodyRich ?? plainTextToRichText(abstract.body);
  const wordCount = countWords(abstract.body);
  const researchCategory = formatResearchCategory(
    abstract.researchCategory,
    abstract.researchCategoryOther,
  );
  const roleList = authorRoleList(abstract.authorList ?? [], submitter);
  const legendRoles: AuthorRole[][] = credits.advisor
    ? [...roleList, ["facultyAdvisor"]]
    : roleList;

  return (
    <article className={`${styles.preview} ${fill ? styles.previewFill : ""}`}>
      {researchCategory ? (
        <p className={styles.previewResearchCategory}>{researchCategory}</p>
      ) : null}
      <h3 className={styles.previewTitle}>
        {abstract.title || <span className={styles.missing}>Untitled abstract</span>}
      </h3>

      {hasStructuredAuthors ? (
        <p className={styles.previewAuthors}>
          {credits.authors.map((author, index) => {
            const roles = roleList[index];
            const presenting = roles.includes("presenting");
            return (
              <Fragment key={index}>
                {index > 0 ? ", " : null}
                <span className={presenting ? styles.presenting : undefined}>
                  {author.name || "Unnamed author"}
                </span>
                {author.number || roles.length > 0 ? (
                  <sup>
                    {author.number}
                    <AuthorRoleMarks roles={roles} />
                  </sup>
                ) : null}
              </Fragment>
            );
          })}
        </p>
      ) : abstract.authors ? (
        <p className={`${styles.previewAuthors} ${styles.preserveLines}`}>
          {abstract.authors}
        </p>
      ) : (
        <p className={`${styles.previewAuthors} ${styles.missing}`}>
          No authors listed
        </p>
      )}

      {credits.advisor ? (
        <p className={styles.previewAdvisor}>
          {credits.advisor.name}
          <sup>
            {credits.advisor.number}
            <AuthorRoleMarks roles={["facultyAdvisor"]} />
          </sup>
        </p>
      ) : null}

      {credits.affiliations.length > 0 ? (
        <ol className={styles.previewAffiliations}>
          {credits.affiliations.map((affiliation) => (
            <li key={affiliation.number}>
              <sup>{affiliation.number}</sup> {affiliation.label}
            </li>
          ))}
        </ol>
      ) : abstract.affiliation ? (
        <p className={`${styles.previewAffiliationsLegacy} ${styles.preserveLines}`}>
          {abstract.affiliation}
        </p>
      ) : (
        <p className={`${styles.previewAffiliationsLegacy} ${styles.missing}`}>
          No affiliations listed
        </p>
      )}
      <AuthorRoleLegend roles={rolesPresent(legendRoles)} />

      {ops.length > 0 ? (
        <RichTextView
          className={styles.previewBody}
          ops={ops}
          highlights={highlights}
          activeHighlight={activeHighlight}
          onHighlightClick={onHighlightClick}
          ref={bodyRef}
        />
      ) : (
        <p className={styles.missing}>No abstract text yet.</p>
      )}

      {abstract.keywords.length > 0 || showWordCount ? (
        <div className={styles.previewFooter}>
          {abstract.keywords.length > 0 ? (
            <p className={styles.previewKeywords}>
              <strong>Keywords:</strong> {abstract.keywords.join(", ")}
            </p>
          ) : (
            <span />
          )}
          {showWordCount ? (
            <p
              className={`${styles.previewWordCount} ${
                wordCount > ABSTRACT_WORD_LIMIT ? styles.wordOver : ""
              }`}
            >
              {wordCount} / {ABSTRACT_WORD_LIMIT} words
            </p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
