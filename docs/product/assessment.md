# Repository assessment

Baseline observed on December 3, 2026 at `f3edf90` in the local checkout and configured GitHub `main`. GitHub marks the mobile redesign merged. Its merge commit `d5cde45` was absent from the baseline. The historical change includes mobile layout, draft recovery, and PWA asset preparation. Compare those changes and the associated browser acceptance before closing overlapping work. [Mobile redesign PR #19](https://github.com/nttnguyen136/yonote/pull/19) · [Browser acceptance issue #14](https://github.com/nttnguyen136/yonote/issues/14)

| Area | Baseline | Implication |
| --- | --- | --- |
| Markdown | The shared React Markdown preview uses GFM, rehype sanitization, and raw HTML skipping. Private and authenticated notes, imported previews, and Public Shares use it. | Extend the shared pipeline. Verify existing footnote and table support before adding functionality. Equation syntax, GitHub callouts, highlighted fenced code, copy, heading navigation, and frontmatter need explicit implementation or validation. |
| Editor | CodeMirror 6 provides undo, find, folding, formatting commands, responsive Edit and Preview tabs, split layout, and View-only Mode. | Extend the command infrastructure and keep the original Markdown as the editor value. |
| Cloud Mode | A Cloudflare Worker uses D1, session tokens in page memory, optimistic note versions, and capability URLs for Public Shares. External API v1 has scoped API keys, cursor pagination, and title-only search. | Keep existing API and concurrency contracts. Append operations need expected-version updates. Preserve Public Share isolation. |
| Private Offline Mode | One localStorage snapshot stores notes, selection, View-only state, active mode, and Mermaid and PlantUML source. The current reader can drop invalid entries and fall back to starter content. | Use strict, lossless migration separate from the forgiving legacy reader. Preserve the raw source and block write-back during recovery. Never persist Cloud Notes or credentials through the offline store. |
| Portability | Single-note Markdown export and single Markdown import already work. Cloud Mode imports open a temporary local preview. Offline imports create an Offline Note in View-only Mode. | Keep both workflows. Add transactional bulk import, backup and restore, history, trash, and assets after defining durable storage. |
| Knowledge | Notes already have stable IDs. The app performs deferred title and content search, and lists updates and pinned notes. | Reuse IDs and search. Add metadata, wiki-link resolution, backlink indexing, and graph interaction. |
| Visuals | Live Diagram already provides Mermaid and PlantUML templates, source and SVG export, touch zoom and pan, and fullscreen in Private Offline Mode. | Reuse diagram controls and local export behavior. Defer additional visual workspace formats until storage can preserve their assets. |
| Study and AI | The baseline has no study scheduler, MCP server, or AI integration. | Build study tools around portable Markdown and local review state. Evaluate local-only AI separately from Cloud Mode MCP. |
| PWA | The service worker caches the shell, discovers some JavaScript imports, and excludes API requests. Its discovery has no explicit coverage for lazy CSS and fonts. | Include production-emitted styles, fonts, and workers in offline validation when adding lazy features. |

The baseline `npm run typecheck`, `npm test`, and `npm run build` passed. The build reported local secret configuration, Wrangler logging, and large diagram chunks. These findings establish a starting point for later sprint comparisons.

## Open risks

- The authenticated Cloud Mode list currently retrieves up to 500 full notes. Workspace-wide Cloud search and graph features need explicit pagination or visible incomplete results when the workspace exceeds this limit.
- Browser-managed storage can be unavailable or evicted. Private Offline Mode recovery depends on verifiable, restorable backups and a user-visible failure path.
- The README records that the repository's license is undecided. Review third-party licenses as packages enter the build.
