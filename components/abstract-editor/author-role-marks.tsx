import {
  AUTHOR_ROLE_MARKS,
  AuthorRole,
  presentingNames,
  RoleAuthor,
  SubmitterIdentity,
  submitterDisplayName,
} from "@/lib/authorRoles";
import styles from "./abstract-editor.module.scss";

/**
 * The superscript role symbols after an author's name (✉ † ‡), from the one
 * shared map in lib/authorRoles. Each glyph carries its role name for screen
 * readers and on hover. Render inside a <sup>.
 */
export function AuthorRoleMarks({ roles }: { roles: ReadonlyArray<AuthorRole> }) {
  return (
    <>
      {roles.map((role) => (
        <span
          key={role}
          role="img"
          className={styles.roleMark}
          aria-label={AUTHOR_ROLE_MARKS[role].label}
          title={AUTHOR_ROLE_MARKS[role].label}
        >
          {AUTHOR_ROLE_MARKS[role].glyph}
        </span>
      ))}
    </>
  );
}

/** One legend line per role used in this author list, in ✉ † ‡ order. */
export function AuthorRoleLegend({ roles }: { roles: ReadonlyArray<AuthorRole> }) {
  if (roles.length === 0) return null;
  return (
    <ul className={styles.roleLegend} aria-label="Author roles">
      {roles.map((role) => (
        <li key={role}>
          <span aria-hidden="true" className={styles.roleMark}>
            {AUTHOR_ROLE_MARKS[role].glyph}
          </span>{" "}
          {AUTHOR_ROLE_MARKS[role].label}
        </li>
      ))}
    </ul>
  );
}

/** "Corresponding author: name, email" and "Presenting author(s): names". */
export function AuthorRoleSummary({
  authors,
  submitter,
}: {
  authors: ReadonlyArray<RoleAuthor>;
  submitter?: SubmitterIdentity;
}) {
  const presenters = presentingNames(authors);
  const name = submitter ? submitterDisplayName(submitter) : "";
  return (
    <dl className={styles.roleSummary}>
      {submitter ? (
        <div>
          <dt>Corresponding author</dt>
          <dd>
            {[name, submitter.email && submitter.email !== name ? submitter.email : null]
              .filter(Boolean)
              .join(", ")}
          </dd>
        </div>
      ) : null}
      <div>
        <dt>Presenting author{presenters.length === 1 ? "" : "(s)"}</dt>
        <dd>
          {presenters.length > 0 ? (
            presenters.join(", ")
          ) : (
            <span className={styles.missing}>None selected</span>
          )}
        </dd>
      </div>
    </dl>
  );
}
