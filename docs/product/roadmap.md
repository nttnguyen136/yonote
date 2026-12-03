# Sprint roadmap

The [Product Backlog](backlog.md) owns priority, estimates, dependencies, and acceptance criteria. Sprint numbers indicate delivery order. Estimates are relative effort and will be refined during sprint review.

| Sprint | Deliverable | Exit criteria |
| --- | --- | --- |
| 1 | Rich Markdown foundation | Notes render math, callouts, highlighted code, and anchored headings. Authors can insert equations, readers can copy code and use the table of contents, and richer notes open on a cold offline path after PWA preparation. |
| 2 | Editor productivity | Common actions work through CodeMirror and a touch-accessible palette. Quick Capture, templates, checklists, and table editing preserve Markdown and existing save semantics. |
| 3 | Storage and data reliability | A verified Private Offline Mode migration preserves legacy data. Backups, restore, import, export, history, trash, and attachments have recovery paths, including quota and concurrent edits. |
| 4 | Visualization and document export | Validated local CSV and JSON power seven chart types. Charts have tooltips, accessible data, and PNG export. Notes export to sanitized HTML and browser-generated PDF. |
| 5 | Knowledge management | Metadata, nested folders, stable wiki links, recent and daily views, and search share an index. Local/global graph views support touch, keyboard-accessible note navigation, and filters. |
| 6 | Advanced editor and visual workspace | Source, Split, Live Preview, Reading, and Focus are usable across breakpoints. Mind maps, whiteboards, connected-note canvas, and Kanban use portable documents and work offline. |
| 7 | Learning tools | Markdown flashcards and cloze cards can be reviewed offline. Review sessions persist scheduling and progress without changing note Markdown. |
| 8 | MCP and optional AI research | Record the integration threat model before enabling MCP. All nine MCP tools have scoped Cloud Mode access, tested errors and concurrency, and client guides. Local AI ideas have a feasibility record with opt-in defaults. |
| 9 | Advanced privacy | Document the threat model and recovery. Where the supported browser and storage behaviors meet the acceptance criteria, ship encrypted local workspace, protected backups, and locking. |

Storage precedes visuals and study so persistent state and larger assets use the verified local store. The early editor templates can be bundled examples, with user-managed templates landing once durable storage is available. Chart blocks can start with inline data and add attachment references using the same local asset store. Metadata and link indexes precede graph and tag-scoped MCP tools.

Each sprint produces focused PRs, issue links, synchronized documentation, validation evidence, and a sprint report. Record the baseline, then run type checking, targeted tests, and a production build. Verify relevant desktop and mobile workflows, both display themes, and Private Offline Mode network isolation. Review each change against the repository's branch protection and issue tracker conventions.
