# Interactive checklists and table of contents

## Checklists

Write a GFM task with a list marker followed by `[ ]` or `[x]`.

```markdown
- [ ] Instrument the new feature
  - [x] Verify the migration on a test workspace
1. [ ] Review the deployment notes
```

Select a checkbox in an editable note’s preview to change that marker in the Markdown source. Bullet, numbered, nested, and blockquoted tasks work, including tasks with identical text. View-only notes, transient imports, and public shares show the recorded checkbox state.

The preview locates checkboxes in parsed GFM list items. It validates the bracketed marker within that item’s source range and changes only its check character. The workspace verifies that the active note content still matches the rendered source before saving the change. Rare multiline markers whose bracketed content spans lines stay read-only in the preview.

## Contents

Open **Contents** in Preview to navigate a note with two or more headings. The same list is available in Focus and on public shares. Select a heading to follow its fragment link. Repeated headings have distinct IDs, and editing a heading updates the list.

Both features run in the browser and work in Private Offline Mode. The targeted tests cover repeated, ordered, nested, blockquoted, and CRLF task markers, unchanged fenced examples, validation of incorrect offsets, and heading IDs and source positions.
