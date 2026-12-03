# Rich Markdown

YONOTE renders rich Markdown in Cloud Mode, Private Offline Mode, imported previews, and Public Shares. Markdown remains the editable source and the format used by Markdown export.

## Equations

Type `$x^2 + y^2$` for inline math. Use `\$` for a literal dollar sign. Put each delimiter on its own line for a display equation.

```markdown
$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$
```

The **Insert inline math** and **Insert display math** toolbar actions wrap the selection or insert a selected sample expression. Invalid expressions and expressions larger than 4,096 characters display their source. KaTeX uses local fonts, exposes a MathML representation, and limits expansion and sizing. Commands that embed external resources are disallowed.

## Callouts and code

```markdown
> [!TIP]
> Keep a copy of important notes.
```

Use `NOTE`, `TIP`, `IMPORTANT`, `WARNING`, or `CAUTION` at the beginning of a top-level blockquote. The marker goes on its own line. Ordinary and nested blockquotes retain their Markdown rendering.

Give a fenced code block a language to highlight it. Supported languages include Bash, CSS, HTML/XML, JavaScript, JSON, Markdown, Python, SQL, and TypeScript. **Copy code** copies the code body without its fence. Unknown languages and large blocks use plain text. Mermaid and PlantUML remain dedicated diagram fences. Clipboard access depends on browser permission and a secure context.

## Navigation and formatting

- Headings have a fragment link and a document with at least two headings gets a collapsible **Contents** section. Add `[Jump](#heading-text)` to link within a note. Duplicate headings receive distinct fragment IDs.
- A YAML frontmatter block at the start of a note remains in the Markdown source and is hidden in the preview. For example, begin a note with `---`, `title: Example`, and `---` on successive lines. Frontmatter is recognized as syntax. Workspace metadata is managed separately.
- Reference footnotes with `[^id]` and define them with `[^id]: Footnote text`. Footnotes have forward and return links. GFM tables preserve column alignment, and wide tables can scroll horizontally.

After one successful online PWA installation, Private Offline Mode can render these features on first use without a network connection. Remote images display their alt text. See [Sprint 1 verification](../sprints/sprint-01.md) and the [renderer decision](../adr/0001-rich-markdown-renderer.md).
