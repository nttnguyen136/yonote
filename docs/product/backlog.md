# Product Backlog

This file owns the sprint ordering, priority, estimates, and acceptance criteria. GitHub issues track execution. Preserve the stable IDs when refining or splitting an issue, and record the relationship between parent and child items.

P0 covers essential functionality and data integrity, P1 covers high-value productivity, P2 covers advanced capabilities, and P3 covers experiments. Points are relative estimates on a 1, 2, 3, 5, 8 scale. Split larger items into reviewable PRs before implementation.

## Delivery status

Sprint 1, Sprint 2, and Sprint 3 have implementation PRs open for review. The [feature matrix](feature-matrix.md) links to the sprint results and the mode-specific boundaries. [Sprint 1 PR #35](https://github.com/nttnguyen136/yonote/pull/35) · [Sprint 2 PR #67](https://github.com/nttnguyen136/yonote/pull/67) · [Sprint 3 PR #68](https://github.com/nttnguyen136/yonote/pull/68)

## GitHub epics

| Epic | GitHub issue |
| --- | --- |
| Rich Markdown Experience | [#20](https://github.com/nttnguyen136/yonote/issues/20) |
| Advanced Editor & Productivity | [#21](https://github.com/nttnguyen136/yonote/issues/21) |
| Data Visualization | [#22](https://github.com/nttnguyen136/yonote/issues/22) |
| Knowledge Management | [#23](https://github.com/nttnguyen136/yonote/issues/23) |
| Data Reliability & Portability | [#24](https://github.com/nttnguyen136/yonote/issues/24) |
| Visual Workspace | [#25](https://github.com/nttnguyen136/yonote/issues/25) |
| Learning & Study Tools | [#26](https://github.com/nttnguyen136/yonote/issues/26) |
| AI & MCP Integration | [#27](https://github.com/nttnguyen136/yonote/issues/27) |
| Advanced Privacy & Security | [#28](https://github.com/nttnguyen136/yonote/issues/28) |

## Sprint 1 · Rich Markdown foundation

| ID | Item | Type | Priority / points | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| [MD-01](https://github.com/nttnguyen136/yonote/issues/29) | Record the baseline and prepare offline assets | Task | P0 / 3 | — | Record existing behavior, coverage, and open risks. The installed production build can open note features on their first offline use, including lazy styles and fonts. API traffic stays outside the PWA cache. |
| [MD-02](https://github.com/nttnguyen136/yonote/issues/30) | Read and insert equations | Story | P1 / 5 | MD-01 | The shared preview renders inline and display LaTeX using KaTeX. The CodeMirror toolbar inserts or wraps either expression, with a useful selection after insertion. Malformed math has a readable fallback and rendering requires no external assets. |
| [MD-03](https://github.com/nttnguyen136/yonote/issues/31) | Read callouts and copy highlighted code | Story | P1 / 5 | MD-01 | All five GitHub alert types render with accessible labels. Fenced code for bundled languages highlights and copies the original source. Unknown languages remain readable and Mermaid/PlantUML retain their own rendering. |
| [MD-04](https://github.com/nttnguyen136/yonote/issues/32) | Navigate and read longer notes | Story | P1 / 5 | MD-01 | The TOC and heading links share deterministic IDs for duplicate and multilingual headings. A leading delimited YAML frontmatter block stays in the Markdown and is omitted from the preview body. GFM tables and footnotes remain navigable and readable on small screens. |

## Sprint 2 · Editor productivity

| ID | Item | Type | Priority / points | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| [ED-01](https://github.com/nttnguyen136/yonote/issues/34) | Use commands and shortcuts | Story | P1 / 5 | MD-02 | Slash commands and a keyboard/touch-accessible command palette invoke a shared command registry. Escape dismisses menus, typing and IME input remain usable, and commands respect View-only Mode. |
| [ED-02](https://github.com/nttnguyen136/yonote/issues/41) | Capture notes and start from templates | Story | P1 / 5 | ED-01 | Start a note with an empty capture or a bundled Markdown template, review its content, and save in the current workspace. Cancel leaves existing content untouched. User-managed templates build on DR-01. |
| [ED-03](https://github.com/nttnguyen136/yonote/issues/37) | Edit interactive checklists | Story | P1 / 3 | ED-01 | Toggling a task updates the corresponding Markdown marker as a reversible edit. Nested tasks and repeated labels target the correct marker. Public Shares and View-only Mode remain read-only. |
| [ED-04](https://github.com/nttnguyen136/yonote/issues/39) | Edit Markdown tables | Story | P1 / 5 | ED-01, MD-04 | Insert tables and edit cells, rows, columns, and alignment from desktop or touch controls. Preserve escaped pipes and unknown source syntax, and retain a CodeMirror undo path. |
| [ED-05](https://github.com/nttnguyen136/yonote/issues/40) | Find and replace in notes | Story | P1 / 3 | ED-01 | Existing CodeMirror find evolves to a discoverable replace flow with match count, navigation, and keyboard/touch access. Replace and replace-all are undoable and respect read-only state. |

## Sprint 3 · Storage and data reliability

| ID | Item | Type | Priority / points | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| [DR-01](https://github.com/nttnguyen136/yonote/issues/36) | Migrate Private Offline Mode to IndexedDB | Task | P0 / 8 | MD-01 | Strictly validate the legacy snapshot and copy it transactionally without modifying the original. Reload, retry, invalid input, quota errors, and concurrent tabs preserve committed and recoverable content. Carry over stable IDs, view state, and both diagram sources. |
| [DR-02](https://github.com/nttnguyen136/yonote/issues/38) | Back up and restore a workspace | Story | P0 / 8 | DR-01 | A versioned backup includes all supported workspace records and assets. Validate before restore, preview collisions, preserve the current workspace on failure, and verify a round trip in a clean profile. |
| [DR-03](https://github.com/nttnguyen136/yonote/issues/43) | Import and export Markdown in bulk | Story | P1 / 5 | DR-02 | Import multiple supported files with per-file feedback and explicit collision handling. Export portable Markdown and a workspace ZIP with deterministic, safe filenames and local attachments where available. |
| [DR-04](https://github.com/nttnguyen136/yonote/issues/46) | Recover deleted notes and earlier versions | Story | P0 / 8 | DR-01 | Trash restore keeps the original note ID. History restores as a new version, preserving earlier snapshots. Note/history changes commit together and Cloud Mode API compatibility and conflict handling are preserved. |
| [DR-05](https://github.com/nttnguyen136/yonote/issues/42) | Manage local attachments and storage usage | Story | P1 / 8 | DR-01, DR-02 | Store local files and images by stable references, render supported images offline, report usage and quota failures, and include attachments in backup and restore. Clean up object URLs. |
| [DR-06](https://github.com/nttnguyen136/yonote/issues/45) | Report stale or failed local saves | Bug | P0 / 3 | DR-01 | Two tabs cannot silently overwrite an Offline Note. Failed writes show the last durable state and offer draft export or a safe retry. |

## Sprint 4 · Visualization and export

See the [Sprint 4 report](../sprints/sprint-04.md) for implementation and verification.

| ID | Item | Type | Priority / points | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| [CH-01](https://github.com/nttnguyen136/yonote/issues/33) | Select a chart engine and define chart syntax | Spike | P1 / 3 | MD-01 | Compare Chart.js and ECharts using production bundle deltas, offline assets, accessibility, license, and maintenance. Document the chosen declarative CSV/JSON format and chart limits in an ADR. |
| [CH-02](https://github.com/nttnguyen136/yonote/issues/48) | Render and export interactive charts | Story | P1 / 8 | CH-01, DR-05 | Support bar, line, pie, doughnut, scatter, area, and radar with validated local data, touch tooltips, responsive layout, a keyboard-accessible data view, and PNG export. Reject unknown or oversized definitions and provide reusable examples. |
| [CH-03](https://github.com/nttnguyen136/yonote/issues/55) | Export notes to HTML and PDF | Story | P1 / 5 | MD-04, CH-02 | Export a standalone sanitized HTML document and provide a print-to-PDF workflow with readable page breaks and local rendering. Export includes supported text, equations, diagrams, charts, and attachment previews within documented limits. |

## Sprint 5 · Knowledge management

| ID | Item | Type | Priority / points | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| [KM-01](https://github.com/nttnguyen136/yonote/issues/44) | Manage tags, folders, and note metadata | Story | P1 / 8 | DR-01, MD-04 | Users can tag, inspect metadata, and move notes in a nested folder tree. Validate duplicate names, prevent folder cycles, and preserve existing Cloud Mode contracts and Markdown. |
| [KM-02](https://github.com/nttnguyen136/yonote/issues/51) | Link notes with stable wiki links | Story | P1 / 8 | KM-01 | `[[Note Name]]` resolves within the active workspace. Autocomplete records a durable target ID and a selected target survives rename. Duplicate names and missing targets have clear resolution controls. |
| [KM-03](https://github.com/nttnguyen136/yonote/issues/53) | Find backlinks, related notes, and broken links | Story | P1 / 5 | KM-02 | Derive inbound and related links from the workspace index and distinguish ambiguous and unresolved targets. Updates, renames, deletion, and restore refresh derived views without sharing private data. |
| [KM-04](https://github.com/nttnguyen136/yonote/issues/49) | Navigate Daily Notes, Recent Notes, and advanced search | Story | P1 / 5 | KM-01 | Open one Daily Note per local date, list recent notes, and combine text with metadata filters. Highlight text matches accessibly and keep searches scoped to the current workspace. |
| [KM-05](https://github.com/nttnguyen136/yonote/issues/60) | Explore local and global knowledge graphs | Story | P2 / 8 | KM-03 | Record the graph engine evaluation. Users can zoom, pan, select a node, highlight connected notes, filter by tags and folders, and open a note from either graph. Provide a keyboard-accessible list with the same navigation. |

## Sprint 6 · Advanced editor and visual workspace

| ID | Item | Type | Priority / points | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| [ED-06](https://github.com/nttnguyen136/yonote/issues/50) | Switch editor modes and navigate the outline | Story | P1 / 8 | ED-01, MD-04 | Source, Split, Live Preview, Reading, and Focus modes preserve Markdown, edits, and save behavior across mobile and desktop. The outline navigates the active note without replacing CodeMirror. |
| [VW-01](https://github.com/nttnguyen136/yonote/issues/47) | Build a mind map workspace | Story | P2 / 5 | DR-05 | Create and edit a portable map with templates, touch zoom and pan, fullscreen, and export. Live Diagram continues to render and export existing sources. |
| [VW-02](https://github.com/nttnguyen136/yonote/issues/54) | Build an Excalidraw whiteboard | Story | P2 / 8 | DR-05 | Lazy-load the editor, store versioned scenes and local assets, and support templates, touch controls, fullscreen, and portable scene/image export offline. |
| [VW-03](https://github.com/nttnguyen136/yonote/issues/56) | Arrange connected notes on a visual canvas | Story | P2 / 8 | KM-02, DR-05 | Users can open stable linked notes from movable cards and persist layout and connectors. Missing notes are visible and recoverable through workspace restore. |
| [VW-04](https://github.com/nttnguyen136/yonote/issues/57) | Organize work with Kanban | Story | P2 / 5 | ED-03, VW-03 | Users can organize cards in columns with touch and keyboard controls, retain note links, and export board state in a portable format. |

## Sprint 7 · Learning and study

| ID | Item | Type | Priority / points | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| [ST-01](https://github.com/nttnguyen136/yonote/issues/52) | Create Markdown flashcards | Story | P1 / 5 | MD-04, ED-02 | Document and provide templates for Q&A and cloze cards. Parse cards locally and preserve review identity when nearby Markdown moves or changes. |
| [ST-02](https://github.com/nttnguyen136/yonote/issues/58) | Review flashcards with spaced repetition | Story | P1 / 5 | ST-01, DR-01 | Evaluate a simple interval scheduler and document its rules. Show due cards, reveal answers, rate recall, and persist deterministic due dates in Private Offline Mode. |
| [ST-03](https://github.com/nttnguyen136/yonote/issues/62) | Track study sessions and progress | Story | P2 / 5 | ST-02, DR-02 | Start and resume a study session, show due and reviewed counts and progress, and include review data in local backup. |

## Sprint 8 · MCP and optional AI

| ID | Item | Type | Priority / points | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| [PS-01](https://github.com/nttnguyen136/yonote/issues/59) | Define privacy threat model and permissions | Spike | P0 / 3 | DR-01 | Document data flows, browser and device threats, attacker assumptions, recovery, client scopes, and protection limits. This Epic 9 research item precedes MCP. |
| [AI-01](https://github.com/nttnguyen136/yonote/issues/64) | Run scoped Cloud Mode MCP note tools | Story | P1 / 8 | PS-01 | Implement search, list, get, create, update, append, and metadata using External API v1 scopes and version checks. Treat note text as data, return actionable auth/conflict errors, and keep Private Offline Mode outside the integration. |
| [AI-02](https://github.com/nttnguyen136/yonote/issues/66) | Add tag tools and MCP client guides | Story | P1 / 5 | AI-01, KM-01 | Expose list-tags and search-by-tag with read scope and bounded results. Document and smoke-test Codex, Copilot, and a generic MCP client without committing secrets. |
| [AI-03](https://github.com/nttnguyen136/yonote/issues/63) | Evaluate opt-in local AI workflows | Spike | P3 / 5 | PS-01 | Assess local summarization, tagging, Markdown, flashcard and diagram generation, related-note suggestions, semantic search, and BYOK. Document local resource limits, data flows, failure modes, and disabled defaults. External transmission requires explicit approval. |

## Sprint 9 · Advanced privacy and security

| ID | Item | Type | Priority / points | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| [PS-02](https://github.com/nttnguyen136/yonote/issues/61) | Encrypt the local workspace and protected backups | Story | P0 / 8 | PS-01, DR-02, DR-05 | Evaluate feasibility and ship viable protections with Web Crypto, authenticated encryption, unique nonces, and a documented key derivation strategy. Verify unlock and restore after reload, errors on corruption or wrong password, and recoverable conversion. |
| [PS-03](https://github.com/nttnguyen136/yonote/issues/65) | Lock the workspace and protect sensitive notes | Story | P1 / 8 | PS-02 | Explicit and automatic lock remove active decrypted state and block interaction until unlock. Sensitive-note controls respect the threat model, have detached export/recovery guidance, and do not expose decrypted data through Public Shares or integrations. |

## Validation and documentation

Each item needs a focused acceptance check and the repository's typecheck, unit tests, and production build. Test critical storage, security, authentication, and concurrency paths with targeted regression tests. For UI changes, capture keyboard and touch checks across desktop and mobile. Private Offline Mode changes require a disconnected reload and confirmation of zero API requests. Record user workflows, storage or syntax changes, offline behavior, dependencies, known limitations, and observed results in the feature documentation and sprint report.
