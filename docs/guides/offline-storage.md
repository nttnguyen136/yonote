# Private Offline Mode storage and recovery

## Migration and save recovery

On the first launch after the update, YONOTE validates the legacy browser snapshot and copies its settings and notes in one IndexedDB transaction. It reads the records back before committing. Later launches use IndexedDB and retain the original `localStorage` bytes. Cloud Mode still stores its notes in D1.

If browser storage is full, save a copy of the open draft, free space, and choose **Retry**. If another tab changed the workspace, export your draft before reloading the saved copy. A failed migration leaves the original snapshot available to download. Restore from a verified [workspace JSON backup](../features/workspace-backup.md) when moving to a new browser or device.

## History, Trash, and files

- **History** shows checkpoints for the selected note. Edits close together may share a checkpoint. Restoring a version saves the previous content to history and keeps the current note ID.
- **Trash** recovers a deleted Offline Note with its original ID. Restoring an archive preserves conflicting older copies in history where possible.
- **Attach file** adds a local file of up to 10 MiB while editing. Common raster images display inline. Other files are downloadable. Version 3 backups include file bytes. ZIP exports carry files and relative Markdown links.
- **Storage usage** shows the browser’s estimate for the current origin, which can include the application cache as well as workspace data.

Files referenced by history or Trash remain available. Cloud Mode offers ZIP export of Cloud Notes. Its existing delete and version APIs retain their current behavior.
