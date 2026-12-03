# Sprint 3 · Storage and data reliability

Implementation and review are tracked in [PR #68](https://github.com/nttnguyen136/yonote/pull/68), which builds on the Sprint 2 branch.

## Delivered

| Issue | Result |
| --- | --- |
| [#36 · IndexedDB migration](https://github.com/nttnguyen136/yonote/issues/36) | Private Offline Mode verifies and retains the legacy snapshot, then uses IndexedDB. Startup restores the saved view, selection, and both diagram sources. |
| [#38 · Backup and restore](https://github.com/nttnguyen136/yonote/issues/38) | Version 3 JSON includes notes, diagrams, history, Trash, and attachments. Versions 1 and 2 remain readable. Restore previews notes and conflicts, then applies a transaction. |
| [#43 · Bulk transfer](https://github.com/nttnguyen136/yonote/issues/43) | Private Offline Mode imports multiple Markdown files with per-file feedback. ZIP exports both workspaces and preserves relative attachment references in Private Offline Mode. |
| [#46 · History and Trash](https://github.com/nttnguyen136/yonote/issues/46) | Private Offline Mode restores previous Markdown or a deleted note under its original ID. Changes to notes and archives commit together. |
| [#42 · Attachments and usage](https://github.com/nttnguyen136/yonote/issues/42) | Private Offline Mode stores local files and images with stable references and reports browser storage usage. |
| [#45 · Failed or stale writes](https://github.com/nttnguyen136/yonote/issues/45) | Quota errors and stale tabs preserve recoverable drafts. A pending Cloud result cannot populate Private Offline Mode after a workspace transition. |

## Validation

- `npm run typecheck`, `npm test`, and `npm run build` passed. The build reports large diagram chunks and missing local Worker secrets.
- Desktop Chromium verified legacy migration, note history and Trash recovery, local image attachment, backup download, portable ZIP, and bulk import. A second browser test covered competing tabs, draft export, a simulated quota failure, retry, and Exit.
- Mobile Chromium in a clean 390 px dark profile imported a workspace JSON backup and displayed the restored attachment. A cold reload with the preview server stopped used the installed PWA, with zero API or external service requests and no console or page errors in Private Offline Mode.
- A delayed mocked Cloud delete was completed after switching to Private Offline Mode. The private backup contained no Cloud Notes.

## Boundaries

- IndexedDB, JSON backup and restore, bulk import, history, Trash, and attachments apply to Private Offline Mode. Cloud Mode supports Markdown ZIP export and retains existing authenticated D1 behavior and External API contracts.
- JSON and ZIP each have a documented 64 MiB limit. Backups contain readable data. Browser storage estimates are origin-wide and include assets beyond notes.
- HTML/PDF and chart work remain in Sprint 4. See the [storage decision](../adr/0002-indexeddb-workspace.md) and [recovery guide](../guides/offline-storage.md).
