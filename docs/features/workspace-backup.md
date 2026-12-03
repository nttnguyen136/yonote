# Private Offline workspace backup

Workspace backups preserve Private Offline Mode notes, Live Diagram sources, note history, Trash, and local attachments as applicable to the file version. Backups contain unencrypted content and should be kept somewhere you control. Cloud Mode notes and credentials stay outside the export.

## Current format

The envelope has `format: "yonote-offline-workspace"`, `version`, `exportedAt` in Unix milliseconds, and a `workspace` object. The workspace includes note IDs, titles, Markdown, pin state, versions and timestamps, plus selection, workspace view, View-only state, active mode, and both Mermaid and PlantUML sources. Export uses the active workspace snapshot so it can include edits still awaiting persistence.

Version 1 covers the workspace records. Version 2 adds an `archive` with `history` and `trash`. History records contain a snapshot ID, note, and save time. Trash records contain a note and deletion time. Version 3 adds `archive.attachments`. Each attachment has an ID, name, media type, creation time, and base64-encoded bytes. Version 1 and version 2 files remain importable.

Limit each attachment to 10 MiB and the complete JSON file to 64 MiB, including metadata and base64 overhead. Import validates all records before presenting a restore preview. Invalid shapes, unknown versions or fields, duplicate IDs, conflicting active and trashed note IDs, missing selection targets, and oversized payloads are rejected as a whole. Supported raster images are previewed through the local attachment viewer. Other attachment types are available for download.

## Restore behavior

The restore preview identifies new notes, identical notes, conflicting note IDs, and the archive record counts. Merging the backup appends new notes and preserves current drafts, workspace settings, and diagram sources. Identical notes are skipped. When a backup contains different content under an existing ID, the preview reports the conflict and keeps the existing note. Notes with the same title and different IDs remain distinct.

An explicit workspace replacement can recover the backup's selection, notes, and diagram drafts. Save a copy of the current workspace first. The restore plan preserves the current session's active mode. Both restore choices merge incoming archive records into the same storage commit. A different attachment with the same ID stops the restore. If another tab saves after preview, reopen the backup and review the latest workspace before applying it.

Unit tests cover note drafts, diagrams, history, Trash, attachment bytes, older backup versions, and validation before the restore preview.
