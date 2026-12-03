# ADR 0001 · Extend the shared Markdown renderer

## Context

Workspace notes, file previews, and Public Shares use React Markdown. The preview already renders GFM and dispatches Mermaid and PlantUML locally. YONOTE needs richer syntax and consistent offline behavior across these entry points.

## Decision

Keep the existing React Markdown and CodeMirror architecture. Recognize math and leading YAML in the remark stage. Keep raw HTML disabled and sanitize Markdown before generated callouts, headings, TOC, and footnote link repair. Generate those elements from sanitized content with fixed tags and properties. Keep fragment navigation in the current document and block automatic external image requests.

Load KaTeX only when a math node is encountered, with trust disabled, bounded expression length and expansion, and local styles and fonts. Load the Highlight.js core and a small grammar set through Lowlight only when a supported fenced block needs them. Render the token tree as React nodes. Delegate diagram fences to their existing renderers.

## Consequences

Ordinary notes use the common parser without executing the math or code engines. PWA installation downloads the built feature assets to support first use offline, so cache size grows independently of the initial JavaScript route. KaTeX, Lowlight, and the remark plugins use MIT licenses. Highlight.js uses BSD-3-Clause. Review those licenses and the dependency lockfile when updating the engines.

The production dependency audit identified advisories in the initially selected KaTeX and existing Mermaid dependency trees. Sprint 1 upgrades to KaTeX 0.19.1 and Mermaid 12.4.1, with both Mermaid and the math parser using the same supported KaTeX version. The updated production dependency audit found zero known advisories. Mermaid adds a larger optional layout chunk, which is loaded on demand and included in the offline cache.
