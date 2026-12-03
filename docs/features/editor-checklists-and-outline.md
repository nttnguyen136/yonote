# Interactive checklists and document outline

## Checklists

Write a GFM task with a list marker followed by `[ ]` or `[x]`.

```markdown
- [ ] Instrument the new feature
  - [x] Verify the migration on a test workspace
1. [ ] Review the deployment notes
```

Select a checkbox in an editable note’s preview to change that marker in the Markdown source. Bullet, numbered, nested, and blockquoted tasks work, including tasks with identical text. View-only notes, transient imports, and public shares show the recorded checkbox state.

The preview locates checkboxes in parsed GFM list items. It validates the bracketed marker within that item’s source range and changes only its check character. The workspace verifies that the active note content still matches the rendered source before saving the change. Rare multiline markers whose bracketed content spans lines stay read-only in the preview.

## Outline

Open **Outline** in the editor to navigate to a heading. The outline uses the preview’s Markdown headings and stable fragment IDs, including suffixes for repeated titles. Changes to the note’s headings update the outline. The preview also provides its own collapsible contents list for notes with multiple headings.

Both features run in the browser and work in Private Offline Mode. The targeted tests cover repeated, ordered, nested, blockquoted, and CRLF task markers, unchanged fenced examples, validation of incorrect offsets, and heading IDs and source positions.
