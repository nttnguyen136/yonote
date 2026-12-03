# ADR 0002 · Transactional Private Offline Mode storage

## Context

The legacy workspace stored all notes and interface state in one synchronous `localStorage` record. Version history, Trash, attachments, and concurrent tabs need atomic writes and room for binary data.

## Decision

Keep Private Offline Mode in browser IndexedDB and Cloud Mode in D1. Store settings and ordered note IDs with a workspace revision. A single transaction commits changes to settings, notes, history, Trash, and attachments. Revisions prevent a stale tab from saving over a newer workspace. Keep failed drafts in memory with export and recovery controls.

Copy and verify the legacy snapshot transactionally, retaining its original bytes. Use a versioned JSON backup for a recoverable workspace and ZIP for portable Markdown, diagrams, and attachments. Validate archives before planning any write. ZIP rewrites attachment URLs only in exported Markdown copies.

## Consequences

IndexedDB can be unavailable or quota-limited, so successful hydration and commits are required before applying a transition. Browser data remains device-local. Workspace recovery requires a backup if the browser clears site storage. Cloud Note deletion and External API v1 keep their existing contracts.
