# Markdown table editor

Choose **Table** in the editor toolbar or choose **Markdown table** from the command palette. Place the cursor in an existing GitHub Flavored Markdown table to edit it. From ordinary text, the command inserts a separate table after the current block and preserves the existing text.

Enter Markdown source in each cell. The editor escapes literal `|` characters as `\|` and preserves existing escaped pipes. Choose a column alignment and add or remove rows and columns. Use Tab to move through controls, scroll horizontally to reach wider tables, and press Escape to cancel. Select **Apply** or **Insert table** to write one undoable change to the Markdown source. Cloud Mode follows the normal note save settings, and Private Offline Mode uses the normal local save path.

Example source after applying a table edit:

```markdown
| Task | Count |
| --- | ---: |
| Plan \| review | 2 |
```

The visual editor supports up to 12 columns and 50 body rows. Larger tables and tables with extra source cells can still be edited directly in Markdown. If the document changes while the dialog is open, reopen it to load the current table. The table editor works offline and makes no network requests.
