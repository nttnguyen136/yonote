import type { MarkdownOutlineEntry } from '../lib/markdownStructure.ts';
import './markdown-outline.css';

export function MarkdownOutline({
  entries,
  onNavigate,
}: {
  entries: readonly MarkdownOutlineEntry[];
  onNavigate: (entry: MarkdownOutlineEntry) => void;
}) {
  if (entries.length === 0) return null;

  const firstLevel = entries.reduce((level, entry) => Math.min(level, entry.level), 6);

  return (
    <details className="markdown-outline">
      <summary>Outline</summary>
      <nav aria-label="Document outline">
        <ul>
          {entries.map((entry) => (
            <li key={entry.id} data-depth={entry.level - firstLevel}>
              <button type="button" onClick={() => onNavigate(entry)}>{entry.title}</button>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
