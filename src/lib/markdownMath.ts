import type { KatexOptions } from 'katex';
import { defaultSchema } from 'rehype-sanitize';

export const MAX_EXPRESSION_LENGTH = 4096;

export const equationOptions = {
  trust: false,
  maxExpand: 200,
  maxSize: 20,
  throwOnError: true,
  output: 'htmlAndMathml',
} satisfies KatexOptions;

export const markdownSchema: typeof defaultSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [['className', /^language-./, 'math-inline', 'math-display']],
  },
};
