# Markdown editor commands

The formatting toolbar, Command Palette, and Slash Commands share the editor’s command registry. Commands run on the current note’s Markdown through CodeMirror and use the workspace’s existing save behavior. They are available offline and load no additional data.

## Use the keyboard or touch

- Choose **+Add → Command palette**, or press `Ctrl`/`⌘` + `Shift` + `P` with the editor focused. Search by a command name or a term such as `equation` or `checklist`. Use the arrow keys and `Enter`, or tap a result. Press `Esc` to close the palette.
- Type `/` at the start of an empty line to browse insertion and formatting commands. Continue typing a name such as `/heading`, `/latex`, or `/table`. Choose a suggestion by touch or with the arrow keys and `Enter`. `Esc` dismisses the suggestions and leaves any text you typed. Slash Commands are inactive inside code blocks and within existing text.
- Choose **+Add → Find and replace**, or press `Ctrl`/`⌘` + `F` in the editor, to open the toolbar at the top of the document. Find supports previous and next matches, match case, whole words, and regular expressions. Open **Options & replace** to change matching options, replace the current match, or replace all matches. Read-only editors offer matching options only. `Esc` returns focus to the document.

The palette lists available shortcuts next to commands. Workspace View-only Mode and public shares preserve their existing editing restrictions. A browser can reserve keyboard shortcuts, in which case the toolbar button remains available.
