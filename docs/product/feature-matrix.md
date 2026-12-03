# Feature matrix

The table tracks implementation against the [repository baseline](assessment.md). Work in a draft PR is listed as implemented with its verification coverage in the sprint report. [Product Backlog](backlog.md) · [Sprint 1 report](../sprints/sprint-01.md) · [Sprint 1 draft PR #35](https://github.com/nttnguyen136/yonote/pull/35)

| Capability | Status | Tracking |
| --- | --- | --- |
| GFM tables, task lists, footnotes, and related formatting | GFM support existed at baseline. Draft PR #35 adds mobile table scrolling and footnote navigation. Task interaction and table editing are planned. | MD-04, ED-03, ED-04 |
| Inline and block math, KaTeX, equation insertion | Implemented in draft PR #35. Local styles and fonts verified offline. | MD-02 |
| GitHub callouts, fenced code highlighting, copy code | Implemented in draft PR #35. Local highlighting verified offline. | MD-03 |
| Table of contents, heading anchors, YAML frontmatter | Implemented in draft PR #35. Targeted structure tests passed. | MD-04 |
| Source, Split, Reading, toolbar, keyboard, find/replace | Partial. CodeMirror, desktop split panes, mobile Edit/Preview tabs, and View-only already exist. | ED-01, ED-05, ED-06 |
| Slash commands, command palette, templates, Quick Capture | Missing | ED-01, ED-02 |
| Interactive checklists and Markdown table editor | Partial. Task lists render, with no note-editing interaction. | ED-03, ED-04 |
| Live Preview, Focus, editor outline | Missing | ED-06 |
| Bar, line, pie, doughnut, scatter, area, radar, CSV/JSON charts | Implemented in Sprint 4 | CH-01, CH-02 |
| Chart tooltips, responsive charts, accessible data and image export | Implemented in Sprint 4 | CH-02 |
| Tags, nested folders, note metadata | Partial. Notes have title, pin, version, and timestamps. | KM-01 |
| Wiki links, autocomplete, backlinks, related notes, broken links | Missing | KM-02, KM-03 |
| Daily Notes, Recent Notes, advanced search and result highlighting | Partial. Basic title/body search and update ordering exist. | KM-04 |
| Local and global Knowledge Graph | Missing | KM-05 |
| IndexedDB, safe migration, quota and storage statistics | Partial. Private Offline Mode uses one localStorage snapshot. | DR-01, DR-05 |
| Bulk Markdown import/export, backup, restore, workspace ZIP | Partial. Single Markdown files import and export. | DR-02, DR-03 |
| Note history, restore versions, trash and recovery | Partial. Cloud versions detect conflicts and note deletion is permanent. | DR-04 |
| Local and image attachments | Missing | DR-05 |
| HTML and PDF export | Implemented in Sprint 4 | CH-03 |
| Mermaid and PlantUML, diagram templates and export | Existing. Live Diagram provides touch zoom, pan, fit, and fullscreen. | Preserved in VW-01–VW-04 |
| Mind map, Excalidraw whiteboard, note canvas, Kanban and local visual assets | Missing | VW-01–VW-04 |
| Markdown flashcards, Q&A and cloze, scheduling, sessions, progress | Missing | ST-01–ST-03 |
| Scoped MCP tools and client guides | Partial. External API v1 supplies scoped notes CRUD and title search. | AI-01, AI-02 |
| Optional AI and local semantic search | Missing | AI-03 |
| Encrypted workspace, protected backups, automatic lock and sensitive notes | Partial. Cloud Mode already has session lock and scoped API keys. | PS-01–PS-03 |

## Implementation through Sprint 4

- [Sprint 1](https://github.com/nttnguyen136/yonote/pull/35) adds rich Markdown, document navigation, and offline renderer assets.
- [Sprint 2](../sprints/sprint-02.md) adds commands, capture, built-in templates, checklist editing, the outline, Markdown tables, and improved Find and Replace.
- [Sprint 3](../sprints/sprint-03.md) adds transactional IndexedDB storage, recovery, attachments, JSON backup and restore, and bulk Markdown and ZIP portability. The report records which features are available in each workspace mode.

- [Sprint 4](../sprints/sprint-04.md) adds charts from CSV or JSON, PNG chart downloads, and standalone HTML and print-to-PDF export.
