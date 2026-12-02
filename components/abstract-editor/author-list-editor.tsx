"use client";

import AffiliationPicker from "@/components/affiliations/affiliation-picker";
import Button from "@/components/form/button";
import { Doc, Id } from "@/convex/_generated/dataModel";
import { MAX_ABSTRACT_AUTHORS } from "@/lib/abstractForm";
import {
  AUTHOR_ROLE_MARKS,
  findSubmitterIndex,
  SubmitterIdentity,
} from "@/lib/authorRoles";
import styles from "./abstract-editor.module.scss";

export type AuthorRow = {
  key: string;
  name: string;
  affiliationId?: Id<"affiliations">;
  presenting: boolean;
  facultyAdvisor?: boolean;
  /** Set by the system on the submitter's own row; never a UI choice. */
  isSubmitter?: boolean;
};

export function newAuthorRow(
  fields: Partial<Omit<AuthorRow, "key">> = {},
): AuthorRow {
  return {
    key: crypto.randomUUID(),
    name: "",
    presenting: false,
    ...fields,
  };
}

export default function AuthorListEditor({
  rows,
  onChange,
  known,
  self,
  submitter,
  submitterLabel = "Corresponding author (you)",
  showErrors,
}: {
  rows: ReadonlyArray<AuthorRow>;
  onChange: (rows: AuthorRow[]) => void;
  known: ReadonlyArray<Doc<"affiliations">>;
  /** The signed-in user, offered as a one-click author. */
  self?: { name: string; affiliationId?: Id<"affiliations"> };
  /** The uploader, whose row is the corresponding author. */
  submitter?: SubmitterIdentity;
  submitterLabel?: string;
  showErrors: boolean;
}) {
  function update(key: string, fields: Partial<AuthorRow>) {
    onChange(rows.map((row) => row.key === key ? { ...row, ...fields } : row));
  }

  function move(index: number, offset: number) {
    const next = [...rows];
    const [row] = next.splice(index, 1);
    next.splice(index + offset, 0, row);
    onChange(next);
  }

  function remove(key: string) {
    onChange(rows.filter((row) => row.key !== key));
  }

  function add(fields: Partial<Omit<AuthorRow, "key">> = {}) {
    const previous = rows[rows.length - 1];
    onChange([
      ...rows,
      newAuthorRow({
        // Co-authors usually share the previous author's affiliation.
        affiliationId: previous?.affiliationId,
        ...fields,
      }),
    ]);
  }

  const submitterIndex = findSubmitterIndex(rows, submitter);
  const noPresenter =
    rows.length > 0 &&
    !rows.some((row) => row.presenting && !row.facultyAdvisor);
  const selfListed =
    self !== undefined &&
    rows.some(
      (row) => row.name.trim().toLocaleLowerCase() === self.name.toLocaleLowerCase(),
    );
  const full = rows.length >= MAX_ABSTRACT_AUTHORS;

  return (
    <div className={styles.authorEditor}>
      {rows.length === 0 ? (
        <p className={styles.authorEmpty}>No authors yet.</p>
      ) : (
        <ol className={styles.authorRows}>
          {rows.map((row, index) => (
            <li key={row.key} className={styles.authorRow}>
              <span className={styles.authorIndex} aria-hidden="true">
                {index + 1}
              </span>
              <div className={styles.authorFields}>
                <label className={styles.authorName}>
                  <span>Full name</span>
                  <input
                    value={row.name}
                    aria-invalid={showErrors && !row.name.trim()}
                    className={showErrors && !row.name.trim() ? styles.inputInvalid : undefined}
                    placeholder="e.g. Somchai Jaidee"
                    aria-label={`Author ${index + 1} full name`}
                    onChange={(event) => update(row.key, { name: event.target.value })}
                  />
                </label>
                <div className={styles.authorAffiliation}>
                  <span className={styles.fieldCaption}>Affiliation</span>
                  <AffiliationPicker
                    value={row.affiliationId}
                    known={known}
                    invalid={showErrors && !row.affiliationId}
                    onChange={(affiliationId) => update(row.key, { affiliationId })}
                  />
                </div>
              </div>
              <div className={styles.authorControls}>
                {index === submitterIndex ? (
                  <span className={styles.submitterTag}>
                    <span aria-hidden="true">
                      {AUTHOR_ROLE_MARKS.corresponding.glyph}
                    </span>
                    {submitterLabel}
                  </span>
                ) : null}
                <label
                  className={`${styles.presentingToggle} ${
                    row.facultyAdvisor ? styles.presentingToggleDisabled : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={row.presenting && !row.facultyAdvisor}
                    disabled={row.facultyAdvisor}
                    aria-describedby={
                      row.facultyAdvisor ? `advisor-hint-${row.key}` : undefined
                    }
                    onChange={(event) =>
                      update(row.key, { presenting: event.target.checked })
                    }
                  />
                  Presenting author
                </label>
                {row.facultyAdvisor ? (
                  <span id={`advisor-hint-${row.key}`} className={styles.toggleHint}>
                    Faculty advisors can&apos;t present.
                  </span>
                ) : null}
                <label className={styles.presentingToggle}>
                  <input
                    type="checkbox"
                    checked={row.facultyAdvisor ?? false}
                    onChange={(event) =>
                      update(row.key, {
                        facultyAdvisor: event.target.checked,
                        // Presenters must be eligible students.
                        presenting: event.target.checked ? false : row.presenting,
                      })
                    }
                  />
                  Faculty advisor
                </label>
                <div className={styles.iconButtons}>
                  <button
                    type="button"
                    aria-label={`Move author ${index + 1} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <i className="bx bx-chevron-up" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move author ${index + 1} down`}
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <i className="bx bx-chevron-down" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={styles.removeButton}
                    aria-label={`Remove author ${index + 1}`}
                    onClick={() => remove(row.key)}
                  >
                    <i className="bx bx-x" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {showErrors && noPresenter ? (
        <p className={styles.errorText} role="alert">
          Select at least one presenting author.
        </p>
      ) : null}
      <div className={styles.authorActions}>
        <Button type="button" className="action" disabled={full} onClick={() => add()}>
          Add author
        </Button>
        {self && !selfListed && !full ? (
          <Button
            type="button"
            onClick={() =>
              add({
                name: self.name,
                affiliationId: self.affiliationId,
                isSubmitter: !rows.some((row) => row.isSubmitter),
              })
            }
          >
            Add myself
          </Button>
        ) : null}
        {full ? (
          <span className={styles.helper}>
            Maximum of {MAX_ABSTRACT_AUTHORS} authors.
          </span>
        ) : null}
      </div>
    </div>
  );
}
