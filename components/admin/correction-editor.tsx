"use client";

import AuthorListEditor, {
  AuthorRow,
  newAuthorRow,
} from "@/components/abstract-editor/author-list-editor";
import editorStyles from "@/components/abstract-editor/abstract-editor.module.scss";
import KeywordInput from "@/components/abstract-editor/keyword-input";
import RichTextEditor from "@/components/abstract-editor/rich-text-editor";
import workflow from "@/components/abstract-workflow/workflow.module.scss";
import Button from "@/components/form/button";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { getAbstractProblems, MAX_ABSTRACT_TITLE_LENGTH } from "@/lib/abstractForm";
import { MAX_COMMITTEE_RESPONSE_LENGTH } from "@/lib/abstractWorkflow";
import { errorMessage } from "@/lib/errorMessage";
import {
  ABSTRACT_WORD_LIMIT,
  countWords,
  plainTextToRichText,
  RichTextOp,
  richTextToPlainText,
} from "@/lib/richText";
import { useMutation } from "convex/react";
import { FunctionReturnType } from "convex/server";
import { useMemo, useState } from "react";
import styles from "./admin.module.scss";

type ReviewDetail = NonNullable<FunctionReturnType<typeof api.abstracts.getForReview>>;

/**
 * Lets the committee correct a locked abstract (authors, affiliations,
 * presenting authors, title, keywords, text). Saving creates a new version
 * and, when opened from a request, marks it applied.
 */
export default function CorrectionEditor({
  detail,
  requestId,
  requestMessage,
  onCancel,
  onApplied,
}: {
  detail: ReviewDetail;
  requestId?: Id<"abstractChangeRequests">;
  requestMessage?: string;
  onCancel: () => void;
  onApplied: (version: number) => void;
}) {
  const abstract = detail.abstract;
  const applyCorrection = useMutation(api.abstractWorkflow.applyCorrection);
  const [title, setTitle] = useState(abstract.title);
  const [authors, setAuthors] = useState<AuthorRow[]>(() =>
    (abstract.authorList ?? []).map((author) => newAuthorRow(author)),
  );
  const [keywords, setKeywords] = useState<string[]>(abstract.keywords);
  const [bodyOps, setBodyOps] = useState<RichTextOp[]>(
    () => abstract.bodyRich ?? plainTextToRichText(abstract.body),
  );
  const [response, setResponse] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const bodyText = useMemo(() => richTextToPlainText(bodyOps), [bodyOps]);
  const problems = getAbstractProblems({
    title,
    researchCategory: abstract.researchCategory,
    researchCategoryOther: abstract.researchCategoryOther,
    authorList: authors,
    advisor: abstract.advisor ?? "",
    advisorAffiliationId: abstract.advisorAffiliationId,
    bodyText,
    keywords,
    affiliationDeclared: true,
  });

  async function save() {
    if (problems.length > 0) {
      setError("Fix the problems listed above first.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const version = await applyCorrection({
        abstractId: abstract._id,
        changeRequestId: requestId,
        response: response.trim() || undefined,
        content: {
          title,
          researchCategory: abstract.researchCategory,
          researchCategoryOther: abstract.researchCategoryOther,
          authorList: authors.map(
            ({ name, affiliationId, presenting, facultyAdvisor, isSubmitter }) => ({
              name,
              affiliationId,
              presenting: presenting && !facultyAdvisor,
              facultyAdvisor,
              isSubmitter,
            }),
          ),
          advisor: abstract.advisor ?? "",
          advisorAffiliationId: abstract.advisorAffiliationId,
          bodyRich: bodyOps,
          keywords,
          affiliationDeclared: abstract.affiliationDeclared,
        },
      });
      onApplied(version);
    } catch (caught) {
      setError(errorMessage(caught, "Could not apply the correction."));
      setSaving(false);
    }
  }

  const words = countWords(bodyText);

  return (
    <section className={`${styles.card} ${styles.stack}`} aria-labelledby="correction-heading">
      <div className={styles.header}>
        <div>
          <h2 id="correction-heading">
            {requestId ? "Apply correction" : "Correct abstract"}
          </h2>
          <p>
            Saving creates version {(abstract.currentVersion ?? 1) + 1}. The same
            rules as submission apply.
          </p>
        </div>
      </div>
      {requestMessage ? (
        <div className={workflow.notice}>
          <i className="bx bx-message-detail" aria-hidden="true" />
          <div>
            <h3>The author asked</h3>
            <p>{requestMessage}</p>
          </div>
        </div>
      ) : null}

      <label>
        Title
        <textarea
          className={styles.textArea}
          rows={2}
          maxLength={MAX_ABSTRACT_TITLE_LENGTH}
          value={title}
          onChange={(event) => setTitle(event.target.value.replace(/\n/g, " "))}
        />
      </label>

      <div>
        <h3 className={styles.subheading}>Authors and affiliations</h3>
        <AuthorListEditor
          rows={authors}
          onChange={setAuthors}
          known={detail.affiliations}
          submitter={detail.owner}
          submitterLabel="Corresponding author"
          showErrors
        />
      </div>

      <div>
        <label htmlFor="correction-keywords">Keywords</label>
        <KeywordInput
          id="correction-keywords"
          value={keywords}
          invalid={keywords.length === 0}
          onChange={setKeywords}
        />
      </div>

      <div>
        <h3 id="correction-body-label" className={styles.subheading}>
          Abstract text
        </h3>
        <RichTextEditor
          labelledBy="correction-body-label"
          initialValue={bodyOps}
          invalid={words > ABSTRACT_WORD_LIMIT}
          onChange={setBodyOps}
        />
        <p className={styles.helperText}>
          {words} / {ABSTRACT_WORD_LIMIT} words
        </p>
      </div>

      <label>
        Note to the author (optional, sent by email)
        <textarea
          className={styles.textArea}
          maxLength={MAX_COMMITTEE_RESPONSE_LENGTH}
          value={response}
          onChange={(event) => setResponse(event.target.value)}
        />
      </label>

      {problems.length > 0 ? (
        <ul className={editorStyles.inlineProblems}>
          {problems.map((problem) => (
            <li key={problem.message}>{problem.message}</li>
          ))}
        </ul>
      ) : null}
      {error ? <p className={styles.error}>{error}</p> : null}

      <div className={workflow.footer}>
        <Button type="button" className="secondary" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          className="green"
          disabled={saving || problems.length > 0}
          onClick={() => void save()}
        >
          {saving ? "Saving…" : "Save as new version"}
        </Button>
      </div>
    </section>
  );
}
