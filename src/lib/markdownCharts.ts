export const CHART_TYPES = ['bar', 'line', 'pie', 'doughnut', 'scatter', 'area', 'radar'] as const;
export const CHART_LIMITS = { bytes: 48 * 1024, points: 100, series: 6, text: 120, magnitude: 1e12 };
export type ChartKind = typeof CHART_TYPES[number];

export interface MarkdownChart {
  type: ChartKind;
  title?: string;
  labels: string[];
  series: { name: string; values: number[] }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= CHART_LIMITS.text;
}

function isType(value: unknown): value is ChartKind {
  return CHART_TYPES.some((type) => type === value);
}

function isValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= CHART_LIMITS.magnitude;
}

const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function decimal(value: string): number {
  const text = value.trim();
  return DECIMAL.test(text) ? Number(text) : NaN;
}

function csvRows(source: string): string[][] {
  const rows: string[][] = [];
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\r|\n|$)/y;
  let row: string[] = [];
  while (field.lastIndex < source.length) {
    const match = field.exec(source);
    if (!match) throw new Error('Invalid CSV quoting.');
    row.push(match[1] === undefined ? match[2] : match[1].replaceAll('""', '"'));
    if (row.length > CHART_LIMITS.series + 1) throw new Error('CSV has too many columns.');
    if (match[3] === ',') {
      if (field.lastIndex === source.length) {
        row.push('');
        rows.push(row);
      }
      continue;
    }
    rows.push(row);
    if (rows.length > CHART_LIMITS.points + 1) throw new Error('CSV has too many rows.');
    row = [];
  }
  return rows;
}

function readCsv(source: string): unknown {
  const end = source.search(/[\r\n]/);
  if (end < 0) throw new Error('CSV requires a chart type line, a header, and data rows.');
  const type = source.slice(0, end).trim();
  const [header, ...rows] = csvRows(source.slice(end).replace(/^(?:\r\n|\r|\n)/, ''));
  if (!header || header.length < 2 || !isText(header[0]) || rows.some((row) => row.length !== header.length)) {
    throw new Error('CSV requires a label column and matching numeric series columns.');
  }
  return {
    type,
    labels: rows.map((row) => row[0]),
    series: header.slice(1).map((name, index) => ({ name, values: rows.map((row) => decimal(row[index + 1])) })),
  };
}

export function parseMarkdownChart(source: string): MarkdownChart {
  if (source.length > CHART_LIMITS.bytes || new TextEncoder().encode(source).length > CHART_LIMITS.bytes) {
    throw new Error('Chart source exceeds 48 KiB.');
  }
  const input = source.trim();
  let chart: unknown;
  if (input.startsWith('{') || input.startsWith('[')) {
    try {
      chart = JSON.parse(input);
    } catch {
      throw new Error('Invalid chart JSON.');
    }
  } else {
    chart = readCsv(input);
  }
  if (!isRecord(chart) || Object.keys(chart).some((key) => !['type', 'title', 'labels', 'series'].includes(key))) {
    throw new Error('Use the supported chart fields: type, title, labels, and series.');
  }
  const { type, title, labels, series } = chart;
  if (!isType(type)) throw new Error('Unknown chart type.');
  if (title !== undefined && !isText(title)) throw new Error('Use a title of 1–120 characters.');
  if (!Array.isArray(labels) || !labels.length || labels.length > CHART_LIMITS.points || !labels.every(isText)) {
    throw new Error('Provide 1–100 labels of 1–120 characters each.');
  }
  if (!Array.isArray(series) || !series.length || series.length > CHART_LIMITS.series) {
    throw new Error('Provide 1–6 data series.');
  }
  const validated = series.map((item: unknown) => {
    if (!isRecord(item) || Object.keys(item).some((key) => !['name', 'values'].includes(key)) || !isText(item.name)
      || !Array.isArray(item.values) || item.values.length !== labels.length || !item.values.every(isValue)) {
      throw new Error('Each named series needs one finite number (magnitude at most 1 trillion) per label.');
    }
    return { name: item.name, values: item.values };
  });
  if (new Set(validated.map((item) => item.name)).size !== validated.length) {
    throw new Error('Series names must be unique.');
  }
  if (type === 'scatter' && !labels.every((label) => isValue(decimal(label)))) {
    throw new Error('Scatter chart labels must be numeric X coordinates.');
  }
  if (type === 'radar' && labels.length < 3) throw new Error('Radar charts require at least three labels.');
  if (type === 'pie' || type === 'doughnut') {
    if (validated.length !== 1 || validated[0].values.some((value) => value < 0)
      || !validated[0].values.some((value) => value > 0)) {
      throw new Error('Pie and doughnut charts require one non-negative series with a positive total.');
    }
  }
  return { type, title, labels, series: validated };
}
