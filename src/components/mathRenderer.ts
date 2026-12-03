import katex from 'katex';
import 'katex/dist/katex.min.css';
import { equationOptions } from '../lib/markdownMath.ts';

export function renderEquation(source: string, target: HTMLElement, displayMode: boolean): void {
  katex.render(source, target, {
    ...equationOptions,
    displayMode,
  });
}
