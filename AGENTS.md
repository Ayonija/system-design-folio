<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Chapter content rules

### Figure references must be visible

Name a book figure ("Figure 7-5", "the book's Figure 7-7 example") only on a stage that shows that figure with a visible label. A stage shows a figure in one of two ways:

- Its canvas redraws the figure, and the stage sets `figure: 'Figure 7-2: …'`, which `components/Chapter.tsx` draws as a caption over the canvas.
- Its sandbox widget draws the figure and labels it with the figure number.

Anywhere else, describe it in plain words ("the book's worked example", "stage 9 decodes it") without the figure number. The rule covers stage points, sandbox buttons, chart titles and notes. Redraw figures as graphs or drawings, never as screenshots.

Before you call a chapter done, run `npm run check:figures`. It must report no stage for your chapter.
