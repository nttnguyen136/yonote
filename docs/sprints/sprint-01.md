# Sprint 1 · Rich Markdown Foundation

The goal is to read and write richer Markdown in existing YONOTE notes, including when the device is offline. The [Product Backlog](../product/backlog.md) records acceptance criteria and dependencies for MD-01 through MD-04.

## Verification

| Check | Expected result |
| --- | --- |
| Build baseline | `npm run typecheck`, `npm test`, and `npm run build` pass on the sprint branch. Compare emitted initial and lazy chunk sizes with the baseline. |
| Equations | Insert inline and display math from CodeMirror using keyboard, mouse, and touch. Valid math renders in local, cloud, imported, and shared notes. Invalid math keeps a readable fallback. KaTeX styles and fonts load after a fresh offline reload. |
| Alerts and code | Exercise all five GitHub alert types, an ordinary quote, highlighted and unknown languages, and exact-source copy including whitespace. Mermaid and PlantUML continue to render locally. |
| Navigation | Open the TOC and follow heading links in documents with nested, duplicate, accented, and non-Latin headings. Confirm built-in anchors and note navigation both work in an active workspace and a Public Share. |
| Formatting | Check valid and malformed frontmatter, GFM footnotes and return links, task-list rendering, and wide tables. At mobile sizes, tables scroll horizontally within the note without moving the rest of the interface. |
| Safety | Verify raw note HTML stays inert, untrusted math cannot embed executable or externally fetched content, and rendered Markdown cannot inject arbitrary properties or navigation targets. |
| Offline and responsive | Install the production PWA, wait for its cache to be ready, disable networking, reload into Private Offline Mode, and open a rich note for the first time. Confirm no API requests, no uncaught errors, and working controls on desktop and mobile in light and dark themes. |

## Results

The baseline checkout passed type checking, tests, and a production build. Feature verification is pending Sprint 1 implementation.
