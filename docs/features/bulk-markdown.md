# Bulk Markdown transfer

Bulk transfer prepares a selection of Markdown files for import or packages the workspace for download. All file reads, validation, and ZIP generation run in the browser. Private Offline Mode uses the current local workspace.

## Import multiple files

Select **Import files** to choose UTF-8 `.md`, `.markdown`, or `.txt` files. YONOTE lists the files ready to import and gives a reason for each skipped file. Each file may contain up to 1 MB, with a 64 MiB combined batch limit. Check the preview, then select **Import notes** to create the accepted notes in one workspace save. Files with matching names become separate notes. The title comes from the filename and the selected note opens in View-only Mode.

## Export a workspace ZIP

Select **Export ZIP** to download `yonote-workspace.zip` from either workspace. The archive contains UTF-8 Markdown files in `notes/`. Private Offline Mode includes the original Mermaid and PlantUML sources in `diagrams/` and local files in `attachments/`. Attachment links become relative paths in the exported copies. Other Markdown and line endings are preserved. The combined source and attachment limit is 64 MiB.

Filename generation removes path separators, filters unsafe characters, protects reserved names, and assigns suffixes for names that would collide on case-insensitive filesystems. ZIP entries are sorted by stable note ID and use a fixed ZIP timestamp so identical source snapshots produce the same archive. YONOTE loads the MIT-licensed fflate engine on demand.

The ZIP is a collection of portable files. Use the workspace JSON backup to preserve note IDs, selection, and structured state. The import picker accepts individual Markdown and text files.

## Validation

The library tests check mixed selections, invalid UTF-8, unreadable and oversized files, reserved filenames, filename collisions, deterministic ZIP output, and byte-for-byte Markdown and diagram recovery. The UI callback delegates the actual workspace write to the active workspace.
