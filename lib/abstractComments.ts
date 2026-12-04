import { plainTextToRichText, RichTextOp } from "./richText";

/**
 * Highlight comments are anchored to the abstract body: `start` and `end` are
 * character offsets into the text of its rich-text ops joined together (line
 * breaks included), and `quote` is the text that was highlighted.
 */
export const COMMENT_VISIBILITIES = ["feedback", "private"] as const;
export type CommentVisibility = (typeof COMMENT_VISIBILITIES)[number];

export const MAX_COMMENT_LENGTH = 2000;
export const MAX_COMMENT_QUOTE_LENGTH = 4000;
/** Comments kept per abstract; reads are bounded by this. */
export const MAX_COMMENTS_PER_ABSTRACT = 200;

export type CommentAnchor = { start: number; end: number; quote: string };

/** The ops the body renders from, for old plain-text submissions too. */
export function bodyOps(abstract: {
  bodyRich?: ReadonlyArray<RichTextOp>;
  body: string;
}): ReadonlyArray<RichTextOp> {
  return abstract.bodyRich ?? plainTextToRichText(abstract.body);
}

/** The text comment offsets count in. */
export function anchorText(ops: ReadonlyArray<RichTextOp>): string {
  return ops.map((op) => op.insert).join("");
}

/**
 * Where a comment's quote sits in the current text. The stored offsets win
 * while they still hold the quote; after a revision the quote is looked for
 * again, nearest the old position first. Null when the quote is gone.
 */
export function resolveAnchor(
  text: string,
  anchor: CommentAnchor,
): { start: number; end: number } | null {
  if (!anchor.quote) return null;
  if (text.slice(anchor.start, anchor.end) === anchor.quote) {
    return { start: anchor.start, end: anchor.end };
  }
  let best = -1;
  let from = text.indexOf(anchor.quote);
  while (from !== -1) {
    if (best === -1 || Math.abs(from - anchor.start) < Math.abs(best - anchor.start)) {
      best = from;
    }
    from = text.indexOf(anchor.quote, from + 1);
  }
  return best === -1 ? null : { start: best, end: best + anchor.quote.length };
}

/** A quote on one line, for lists. */
export function quoteSnippet(quote: string, max = 160): string {
  const flat = quote.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
