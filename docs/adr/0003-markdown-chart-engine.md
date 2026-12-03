# ADR 0003 · Chart engine for Markdown

**Decision** · Use Chart.js 4.6.2 for the `chart` fence. Register just the controllers, elements, scales and plugins needed for the seven supported chart types. Keep the renderer behind a dynamic import. The PWA precaches the generated chunk for use after the first online visit.

## Comparison

Both samples registered bar, line, pie, doughnut, scatter, area, and radar, with a title, legend, tooltip and PNG capture. Both used Canvas and the same three-row dataset. Measurements are minified Vite 7.3.6 production JavaScript samples. The engine column is the incremental lazy chunk. The sample shell includes the shared keyboard-operable data table.

| Engine | License | Sample shell (raw / gzip) | Added lazy engine (raw / gzip) |
| --- | --- | ---: | ---: |
| Chart.js 4.6.2 | MIT | 2.3 / 1.2 kB | 203.5 / 70.0 kB |
| Apache ECharts 6.1.0 | Apache-2.0 | 2.3 / 1.1 kB | 574.6 / 195.9 kB |

Chart.js adds one runtime dependency, `@kurkle/color`, and its documented Canvas API covers the required chart types, tooltips and PNG export. ECharts offers additional visualization types and an optional SVG renderer, with more modules to maintain. Both samples rendered all seven charts and generated PNGs in Chromium with external requests blocked. Canvas pointer tooltips are supplemented by an HTML data table with row and column headers. The table supports the same keyboard controls in both samples.

## Input contract

The [chart guide](../features/charts-and-document-export.md) defines the JSON and CSV syntax. The parser accepts a fixed set of types and fields. It limits each fence to 48 KiB UTF-8, 100 points, six series, 120 characters per label/name/title, and numeric magnitudes up to 10¹². Scatter uses numeric X coordinates. Pie and doughnut take one non-negative series with a positive total. Radar requires at least three labels. Configuration functions and remote data URLs are outside the format.

Chart.js receives application-owned options only. JSON and CSV are stored as ordinary Markdown source and rendered locally in both workspaces and Public Shares.
