/**
 * Author role marks shown after an author's name: one shared map so the
 * editor, detail pages, admin views and emails stay identical.
 */

export type AuthorRole = "corresponding" | "presenting" | "facultyAdvisor";

/** Fixed display order: ✉ † ‡. */
export const AUTHOR_ROLE_ORDER: ReadonlyArray<AuthorRole> = [
  "corresponding",
  "presenting",
  "facultyAdvisor",
];

/**
 * `symbol` is the plain glyph. U+2709 has an emoji form on some systems, so
 * the rendered `glyph` adds VARIATION SELECTOR-15 to ask for the text form.
 */
export const AUTHOR_ROLE_MARKS: Record<
  AuthorRole,
  { symbol: string; glyph: string; label: string }
> = {
  corresponding: {
    symbol: "✉",
    glyph: "✉︎",
    label: "Corresponding author",
  },
  presenting: { symbol: "†", glyph: "†", label: "Presenting author" },
  facultyAdvisor: { symbol: "‡", glyph: "‡", label: "Faculty advisor" },
};

export type RoleAuthor = {
  name: string;
  presenting: boolean;
  facultyAdvisor?: boolean;
  isSubmitter?: boolean;
};

/** The submitter's names, as the profile spells them. */
export type SubmitterIdentity = {
  firstName?: string;
  otherName?: string;
  lastName?: string;
  name?: string;
  email?: string;
};

function normalizeName(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

export function submitterDisplayName(identity: SubmitterIdentity): string {
  return (
    [identity.firstName, identity.otherName, identity.lastName]
      .filter(Boolean)
      .join(" ") ||
    identity.name ||
    identity.email ||
    ""
  );
}

function submitterNames(identity: SubmitterIdentity): Set<string> {
  return new Set(
    [
      [identity.firstName, identity.otherName, identity.lastName]
        .filter(Boolean)
        .join(" "),
      [identity.firstName, identity.lastName].filter(Boolean).join(" "),
      identity.name ?? "",
    ]
      .map(normalizeName)
      .filter(Boolean),
  );
}

/**
 * Which author row is the submitter (the corresponding author). A row marked
 * when the submitter added themselves wins; otherwise the first row whose
 * name matches the submitter's profile. -1 when they are not listed.
 */
export function findSubmitterIndex(
  authors: ReadonlyArray<RoleAuthor>,
  identity?: SubmitterIdentity,
): number {
  const marked = authors.findIndex((author) => author.isSubmitter);
  if (marked !== -1 || !identity) return marked;
  const names = submitterNames(identity);
  return authors.findIndex((author) => names.has(normalizeName(author.name)));
}

export function rolesFor(author: RoleAuthor, isSubmitter: boolean): AuthorRole[] {
  return AUTHOR_ROLE_ORDER.filter((role) =>
    role === "corresponding"
      ? isSubmitter
      : role === "presenting"
        ? author.presenting && !author.facultyAdvisor
        : Boolean(author.facultyAdvisor),
  );
}

/** Each author's roles, in list order. */
export function authorRoleList(
  authors: ReadonlyArray<RoleAuthor>,
  identity?: SubmitterIdentity,
): AuthorRole[][] {
  const submitterIndex = findSubmitterIndex(authors, identity);
  return authors.map((author, index) =>
    rolesFor(author, index === submitterIndex),
  );
}

/** Roles that appear at least once, in legend order. */
export function rolesPresent(
  roleList: ReadonlyArray<ReadonlyArray<AuthorRole>>,
): AuthorRole[] {
  const present = new Set(roleList.flat());
  return AUTHOR_ROLE_ORDER.filter((role) => present.has(role));
}

export function roleSymbols(roles: ReadonlyArray<AuthorRole>): string {
  return roles.map((role) => AUTHOR_ROLE_MARKS[role].symbol).join("");
}

export function presentingNames(authors: ReadonlyArray<RoleAuthor>): string[] {
  return authors
    .filter((author) => author.presenting && !author.facultyAdvisor)
    .map((author) => author.name)
    .filter(Boolean);
}

/**
 * Plain-text author line and legend for emails and exports, e.g.
 * "Prawich T.✉†, Somchai J.‡" and ["✉ Corresponding author", "‡ Faculty advisor"].
 */
export function formatAuthorsPlain(
  authors: ReadonlyArray<RoleAuthor>,
  identity?: SubmitterIdentity,
  /** A legacy free-text faculty advisor stored outside the author list. */
  legacyAdvisor?: string,
): { line: string; legend: string[] } {
  const roleList = authorRoleList(authors, identity);
  const parts = authors.map(
    (author, index) => `${author.name}${roleSymbols(roleList[index])}`,
  );
  const allRoles = [...roleList];
  if (legacyAdvisor?.trim()) {
    parts.push(`${legacyAdvisor.trim()}${AUTHOR_ROLE_MARKS.facultyAdvisor.symbol}`);
    allRoles.push(["facultyAdvisor"]);
  }
  return {
    line: parts.join(", "),
    legend: rolesPresent(allRoles).map(
      (role) => `${AUTHOR_ROLE_MARKS[role].symbol} ${AUTHOR_ROLE_MARKS[role].label}`,
    ),
  };
}

/** The presenting-author rules, shared by the editor and the server. */
export function getPresentingProblems(
  authors: ReadonlyArray<RoleAuthor>,
): string[] {
  const problems: string[] = [];
  if (authors.some((author) => author.presenting && author.facultyAdvisor)) {
    problems.push("Faculty advisors can't present.");
  }
  if (!authors.some((author) => author.presenting && !author.facultyAdvisor)) {
    problems.push("Select at least one presenting author.");
  }
  return problems;
}
