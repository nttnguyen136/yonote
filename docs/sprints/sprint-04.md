# Sprint 4 · Visualization and export

Implementation is based on `28716d2`, the merge of Sprint 3 [PR #68](https://github.com/nttnguyen136/yonote/pull/68).

| Issue | Implementation |
| --- | --- |
| [#33 · Select a chart engine and syntax](https://github.com/nttnguyen136/yonote/issues/33) | Selected Chart.js 4.6.2. Its feature-matched sample added 70.0 kB gzip compared with 195.9 kB for Apache ECharts 6.1.0. The [ADR](../adr/0003-markdown-chart-engine.md) records the comparison and input contract. |
| [#48 · Render and export charts](https://github.com/nttnguyen136/yonote/issues/48) | Markdown chart fences accept bounded CSV and JSON for bar, line, pie, doughnut, scatter, area, and radar. The local renderer has touch tooltips, accessible data tables, and a PNG download. |
| [#55 · Export notes to HTML/PDF](https://github.com/nttnguyen136/yonote/issues/55) | Preview offers self-contained HTML and browser print-to-PDF. The export uses the sanitized preview and embeds supported images, charts, both diagram types, and local attachment previews. Equations use MathML. |

## Build and limits

- The chart feature is lazy and added to the production PWA asset manifest. The application does not introduce a chart or conversion service.
- The HTML/PDF controls are available on Private Offline Notes, Cloud Notes, and Cloud Mode Local Preview. Public Shares render charts and offer PNG downloads.
- The note document limit is 24 MiB. PlantUML and local images are rasterized at up to 1,600 px on their longest side. See the [user guide](../features/charts-and-document-export.md) for supported content and limits.
- The changes use the existing Markdown and workspace storage formats and the current Worker routes.

## Validation

- `npm run typecheck`, `npm test` and `npm run build` passed. The production dependency audit reported zero advisories. Vite still flags existing large diagram chunks, and the local Worker reports missing Cloud secrets.
- Desktop Chromium at 1280 px in Light theme verified all seven charts, invalid-type feedback, keyboard access to the data table, a PNG download, and the print iframe under the Worker content security policy.
- The detached HTML was loaded into an isolated Chromium page with networking disabled. It rendered ten embedded images, two MathML equations, the table of contents, and the footnote. A PDF from that document had 11 pages with readable appendix and chart table text and no blank pages. The native print destination is browser-dependent.
- Mobile Chromium at 390 px in Dark theme verified the touch tooltip, both diagram types, a cold reload with networking disabled, PNG and HTML export, and persistence across Exit and re-entry. Private Offline Mode sent zero API or external HTTP requests.
- Mocked API responses verified HTML export from Cloud Notes and Cloud Mode Local Preview, plus chart rendering on Public Shares.

## Main files

- [Chart format and validation](../../src/lib/markdownCharts.ts), [chart block](../../src/components/MarkdownChartBlock.tsx), and [Chart.js setup](../../src/components/markdownChartRenderer.ts).
- [Shared Markdown Preview](../../src/components/MarkdownPreview.tsx), [export controls](../../src/components/NoteExportControls.tsx), and [standalone document builder](../../src/components/noteDocument.ts).
- [Chart tests](../../src/lib/markdownCharts.test.ts), [syntax and export guide](../features/charts-and-document-export.md), and [engine ADR](../adr/0003-markdown-chart-engine.md).

## PR review regression checks

- Export preserves GitHub callout labels, content, and links in HTML and PDF. MathML preserves the explicit zero thickness for a binomial and the normal bar for a fraction.
- At 1280 px and DPR 2, a note with 32 charts used two live canvases and about 9.3 MiB of estimated pixel buffers both on open and after scrolling to the last chart. The export generated all 32 charts in note order using one temporary 760 × 380 canvas at a time.
- With a production preview running, reproduce with `python scripts/smoke-chart-export.py --chromium /usr/bin/chromium`. The script uses Python Playwright, Chromium, and `pdftotext`.
