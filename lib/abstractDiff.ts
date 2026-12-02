import { AbstractResearchCategory, formatResearchCategory } from "./abstractForm";
import { AUTHOR_ROLE_MARKS } from "./authorRoles";

/** The parts of an abstract a version snapshot freezes. */
export type VersionAuthor = {
  name: string;
  affiliationLabel?: string;
  presenting: boolean;
  facultyAdvisor?: boolean;
  isSubmitter?: boolean;
};

export type VersionContent = {
  title: string;
  researchCategory?: AbstractResearchCategory;
  researchCategoryOther?: string;
  authorList: ReadonlyArray<VersionAuthor>;
  advisor?: string;
  advisorAffiliationLabel?: string;
  body: string;
  keywords: ReadonlyArray<string>;
};

export type DiffToken = { kind: "same" | "added" | "removed"; text: string };

export type FieldDiff = {
  field: string;
  /** Word or line level changes; separator is how tokens join back up. */
  tokens: DiffToken[];
  separator: " " | "\n";
};

/** Longest-common-subsequence diff over tokens. Inputs are a few hundred tokens. */
export function diffTokens(
  before: ReadonlyArray<string>,
  after: ReadonlyArray<string>,
): DiffToken[] {
  const rows = before.length;
  const cols = after.length;
  const lengths: number[][] = Array.from({ length: rows + 1 }, () =>
    new Array<number>(cols + 1).fill(0),
  );
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      lengths[i][j] =
        before[i] === after[j]
          ? lengths[i + 1][j + 1] + 1
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (before[i] === after[j]) {
      tokens.push({ kind: "same", text: before[i] });
      i++;
      j++;
    } else if (lengths[i + 1][j] >= lengths[i][j + 1]) {
      tokens.push({ kind: "removed", text: before[i++] });
    } else {
      tokens.push({ kind: "added", text: after[j++] });
    }
  }
  while (i < rows) tokens.push({ kind: "removed", text: before[i++] });
  while (j < cols) tokens.push({ kind: "added", text: after[j++] });
  return tokens;
}

function words(value: string): string[] {
  return value.split(/\s+/).filter(Boolean);
}

export function describeVersionAuthor(author: VersionAuthor): string {
  const roles = [
    author.isSubmitter ? AUTHOR_ROLE_MARKS.corresponding.label : null,
    author.presenting && !author.facultyAdvisor
      ? AUTHOR_ROLE_MARKS.presenting.label
      : null,
    author.facultyAdvisor ? AUTHOR_ROLE_MARKS.facultyAdvisor.label : null,
  ].filter(Boolean);
  return [
    author.name || "Unnamed author",
    author.affiliationLabel ? ` — ${author.affiliationLabel}` : "",
    roles.length > 0 ? ` (${roles.join(", ")})` : "",
  ].join("");
}

/** Field-by-field differences between two versions; unchanged fields are left out. */
export function diffVersions(
  before: VersionContent,
  after: VersionContent,
): FieldDiff[] {
  const changes: FieldDiff[] = [];
  function compare(
    field: string,
    a: string[],
    b: string[],
    separator: FieldDiff["separator"],
  ) {
    if (a.join(separator) === b.join(separator)) return;
    changes.push({ field, tokens: diffTokens(a, b), separator });
  }

  compare("Title", words(before.title), words(after.title), " ");
  compare(
    "Research category",
    words(
      formatResearchCategory(
        before.researchCategory,
        before.researchCategoryOther,
      ) ?? "",
    ),
    words(
      formatResearchCategory(after.researchCategory, after.researchCategoryOther) ??
        "",
    ),
    " ",
  );
  const authorLines = (content: VersionContent) => [
    ...content.authorList.map(describeVersionAuthor),
    ...(content.advisor
      ? [
          describeVersionAuthor({
            name: content.advisor,
            affiliationLabel: content.advisorAffiliationLabel,
            presenting: false,
            facultyAdvisor: true,
          }),
        ]
      : []),
  ];
  compare("Authors", authorLines(before), authorLines(after), "\n");
  compare("Keywords", [...before.keywords], [...after.keywords], "\n");
  compare("Abstract", words(before.body), words(after.body), " ");
  return changes;
}
