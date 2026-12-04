import { RichTextAttributes, RichTextOp } from "@/lib/richText";
import { ReactNode, Ref } from "react";

export type TextHighlight = {
  id: string;
  start: number;
  end: number;
  tone: "feedback" | "private" | "pending";
};

type Run = { text: string; start: number; attributes?: RichTextAttributes };

/**
 * Splits ops into paragraphs (one per line), keeping each run's offset in the
 * ops' joined text so highlights and selections can be mapped to it.
 */
function paragraphsWithOffsets(ops: ReadonlyArray<RichTextOp>): Run[][] {
  const paragraphs: Run[][] = [[]];
  let offset = 0;
  for (const op of ops) {
    op.insert.split("\n").forEach((line, index) => {
      if (index > 0) {
        paragraphs.push([]);
        offset += 1;
      }
      if (line) {
        paragraphs[paragraphs.length - 1].push({
          text: line,
          start: offset,
          attributes: op.attributes,
        });
        offset += line.length;
      }
    });
  }
  return paragraphs.filter((paragraph) =>
    paragraph.some((run) => run.text.trim().length > 0),
  );
}

function format(node: ReactNode, attributes?: RichTextAttributes): ReactNode {
  if (attributes?.script === "sub") node = <sub>{node}</sub>;
  if (attributes?.script === "super") node = <sup>{node}</sup>;
  if (attributes?.underline) node = <u>{node}</u>;
  if (attributes?.italic) node = <em>{node}</em>;
  if (attributes?.bold) node = <strong>{node}</strong>;
  return node;
}

/** Cuts a run where highlights begin or end, noting which cover each piece. */
function pieces(run: Run, highlights: ReadonlyArray<TextHighlight>) {
  const end = run.start + run.text.length;
  const cuts = new Set([run.start, end]);
  for (const highlight of highlights) {
    if (highlight.start > run.start && highlight.start < end) cuts.add(highlight.start);
    if (highlight.end > run.start && highlight.end < end) cuts.add(highlight.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  return points.slice(0, -1).map((from, index) => {
    const to = points[index + 1];
    return {
      start: from,
      text: run.text.slice(from - run.start, to - run.start),
      covering: highlights.filter((item) => item.start < to && item.end > from),
    };
  });
}

/**
 * Renders stored abstract text as React elements (never raw HTML). Each text
 * piece carries `data-start`, its offset in the ops' joined text, which
 * `selectionOffsets` reads back.
 */
export default function RichTextView({
  ops,
  className,
  highlights = [],
  activeHighlight,
  onHighlightClick,
  ref,
}: {
  ops: ReadonlyArray<RichTextOp>;
  className?: string;
  highlights?: ReadonlyArray<TextHighlight>;
  activeHighlight?: string | null;
  /** Called with the ids of the highlights under the click, innermost last. */
  onHighlightClick?: (ids: string[]) => void;
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div className={className} ref={ref}>
      {paragraphsWithOffsets(ops).map((paragraph, index) => (
        <p key={index}>
          {paragraph.flatMap((run) =>
            pieces(run, highlights).map((piece) => {
              const node = (
                <span key={piece.start} data-start={piece.start}>
                  {format(piece.text, run.attributes)}
                </span>
              );
              if (piece.covering.length === 0) return node;
              const ids = piece.covering.map((item) => item.id);
              const tone = piece.covering.some((item) => item.tone === "pending")
                ? "pending"
                : piece.covering.some((item) => item.tone === "feedback")
                  ? "feedback"
                  : "private";
              return (
                <mark
                  key={piece.start}
                  data-comment-ids={ids.join(" ")}
                  data-tone={tone}
                  data-active={
                    activeHighlight && ids.includes(activeHighlight) ? "true" : undefined
                  }
                  onClick={onHighlightClick ? () => onHighlightClick(ids) : undefined}
                >
                  {node}
                </mark>
              );
            }),
          )}
        </p>
      ))}
    </div>
  );
}

/**
 * The current selection as offsets into the text `RichTextView` rendered in
 * `container`, or null when nothing in it is selected.
 */
export function selectionOffsets(
  container: HTMLElement,
): { start: number; end: number; range: Range } | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;

  let start: number | null = null;
  let end: number | null = null;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const owner = node.parentElement?.closest<HTMLElement>("[data-start]");
    if (!owner || !range.intersectsNode(node)) continue;
    const base = Number(owner.dataset.start);
    const length = node.textContent?.length ?? 0;
    if (start === null) {
      start = base + (node === range.startContainer ? range.startOffset : 0);
    }
    end = base + (node === range.endContainer ? range.endOffset : length);
  }
  if (start === null || end === null || end <= start) return null;
  return { start, end, range };
}
