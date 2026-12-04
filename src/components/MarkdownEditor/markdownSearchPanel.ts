import {
  SearchQuery,
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  selectMatches,
  setSearchQuery,
} from '@codemirror/search';
import { runScopeHandlers } from '@codemirror/view';
import type { EditorView, Panel } from '@codemirror/view';

export function createMarkdownSearchPanel(view: EditorView): Panel {
  const document = view.dom.ownerDocument;
  const { readOnly } = view.state;
  let query = getSearchQuery(view.state);

  function textField(name: string, label: string) {
    const field = document.createElement('input');
    field.name = name;
    field.placeholder = label;
    field.setAttribute('aria-label', label);
    field.addEventListener('input', commitQuery);
    return field;
  }

  function checkbox(name: string, label: string) {
    const field = document.createElement('input');
    field.type = 'checkbox';
    field.name = name;
    field.addEventListener('change', commitQuery);
    const wrapper = document.createElement('label');
    wrapper.append(field, label);
    return { field, wrapper };
  }

  function button(name: string, label: string, run: () => void) {
    const control = document.createElement('button');
    control.type = 'button';
    control.name = name;
    control.textContent = label;
    control.addEventListener('click', run);
    return control;
  }

  const searchField = textField('search', 'Find');
  searchField.setAttribute('main-field', 'true');
  const replaceField = textField('replace', 'Replace');
  const matchCase = checkbox('case', 'Match case');
  const regexp = checkbox('re', 'Regex');
  const wholeWord = checkbox('word', 'Whole word');

  function commitQuery() {
    const next = new SearchQuery({
      search: searchField.value,
      replace: replaceField.value,
      caseSensitive: matchCase.field.checked,
      regexp: regexp.field.checked,
      wholeWord: wholeWord.field.checked,
      literal: query.literal,
      test: query.test,
    });
    if (!next.eq(query)) {
      query = next;
      view.dispatch({ effects: setSearchQuery.of(next) });
    }
  }

  function syncQuery(next: SearchQuery) {
    query = next;
    searchField.value = next.search;
    replaceField.value = next.replace;
    matchCase.field.checked = next.caseSensitive;
    regexp.field.checked = next.regexp;
    wholeWord.field.checked = next.wholeWord;
  }

  const advanced = document.createElement('div');
  advanced.className = 'markdown-search-advanced';
  advanced.hidden = true;
  const options = document.createElement('div');
  options.className = 'markdown-search-options';
  options.append(matchCase.wrapper, regexp.wrapper, wholeWord.wrapper);
  advanced.append(options);

  if (!readOnly) {
    const replacements = document.createElement('div');
    replacements.className = 'markdown-search-replacements';
    replacements.append(
      replaceField,
      button('replace', 'Replace', () => replaceNext(view)),
      button('replaceAll', 'Replace all', () => replaceAll(view)),
    );
    advanced.append(replacements);
  }

  const previous = button('prev', '↑', () => findPrevious(view));
  previous.setAttribute('aria-label', 'Previous');
  previous.title = 'Previous match';
  const next = button('next', '↓', () => findNext(view));
  next.setAttribute('aria-label', 'Next');
  next.title = 'Next match';
  const all = button('select', 'All', () => selectMatches(view));
  all.setAttribute('aria-label', 'Select all matches');
  all.title = 'Select all matches';
  for (const control of [previous, next, all]) {
    control.addEventListener('mousedown', (event) => {
      if (document.activeElement === searchField) event.preventDefault();
    });
  }

  const toggleAdvanced = button('options', readOnly ? 'Options' : 'Options & replace', () => {
    advanced.hidden = !advanced.hidden;
    toggleAdvanced.setAttribute('aria-expanded', String(!advanced.hidden));
  });
  toggleAdvanced.setAttribute('aria-expanded', 'false');
  const actions = document.createElement('div');
  actions.className = 'markdown-search-actions';
  actions.append(previous, next, all, toggleAdvanced);

  const close = button('close', '×', () => {
    closeSearchPanel(view);
    if (!view.hasFocus) view.focus();
  });
  close.setAttribute('aria-label', 'Close search');
  close.title = 'Close search';

  const dom = document.createElement('div');
  dom.className = 'markdown-search-panel';
  dom.setAttribute('role', 'search');
  dom.setAttribute('aria-label', readOnly ? 'Find in note' : 'Find and replace in note');
  dom.append(searchField, actions, close, advanced);
  dom.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (runScopeHandlers(view, event, 'search-panel')) {
      event.preventDefault();
    } else if (event.key === 'Enter' && event.target === searchField) {
      event.preventDefault();
      if (event.shiftKey) findPrevious(view);
      else findNext(view);
    } else if (event.key === 'Enter' && event.target === replaceField) {
      event.preventDefault();
      replaceNext(view);
    }
  });

  syncQuery(query);
  return {
    dom,
    top: true,
    mount() {
      searchField.focus({ preventScroll: true });
      searchField.select();
    },
    update({ state }) {
      const next = getSearchQuery(state);
      if (next !== query) syncQuery(next);
    },
  };
}
