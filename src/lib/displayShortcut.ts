export function displayShortcut(shortcut: string): string {
  const platform = typeof navigator === 'undefined' ? '' : navigator.platform;
  const modifier = /Mac|iPhone|iPad|iPod/i.test(platform) ? '⌘' : 'Ctrl';
  return shortcut.replace('Mod', modifier).replaceAll('-', '+');
}
