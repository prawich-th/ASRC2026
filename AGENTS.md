<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->

## Design system
The design system lives at https://claude.ai/artifact/EaTKroAmpmvTh818t3wVzp
Before any UI work, read its project/README.md and project/tokens.json.
Use its tokens instead of hardcoded colours, sizes, radii or shadows.
Brand hues (tu-red, green, orange, gray) must not change.

## Icons
Icons are Boxicons (Pro, basic regular webfont loaded in `app/globals.scss`).
Use `<i className="bx bx-{name}" aria-hidden="true" />`; icon-only buttons need an `aria-label`.
Never guess a name: check it exists in `node_modules/@boxicons/core/icons.json`
(a missing name renders blank). The `boxicons` agent skill
(`.claude/skills/boxicons/SKILL.md`, `.agents/skills/boxicons/SKILL.md`) has the full guide.
