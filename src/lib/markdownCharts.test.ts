import assert from 'node:assert/strict';
import test from 'node:test';
import { CHART_TYPES, parseMarkdownChart } from './markdownCharts.ts';

test('accepts all seven chart types and preserves quoted CSV fields', () => {
  for (const type of CHART_TYPES) {
    const x = type === 'scatter' ? ['1', '2', '3'] : ['A', 'B', 'C'];
    const chart = { type, labels: x, series: [{ name: 'Sales', values: [0, 2, 3] }] };
    assert.deepEqual(parseMarkdownChart(JSON.stringify(chart)), { ...chart, title: undefined });
  }
  const chart = parseMarkdownChart('bar\r\nQuarter,"Sales, net"\r\n"First ""quarter""",1.5\r\n"Second\nquarter",2');
  assert.deepEqual(chart.labels, ['First "quarter"', 'Second\nquarter']);
  assert.deepEqual(chart.series, [{ name: 'Sales, net', values: [1.5, 2] }]);
});

test('rejects unsupported configuration, malformed data and oversized charts', () => {
  const base = { type: 'bar', labels: ['A'], series: [{ name: 'Sales', values: [1] }] };
  for (const chart of [
    { ...base, type: 'custom' },
    { ...base, options: { plugins: ['script'] } },
    { ...base, labels: Array(101).fill('A') },
    { ...base, series: [{ name: 'Sales', values: [1e15] }] },
    { ...base, series: [{ name: 'Sales', values: [null] }] },
    { ...base, series: [...base.series, ...base.series] },
    { ...base, type: 'radar' },
    { ...base, type: 'scatter' },
    { ...base, type: 'pie', series: [{ name: 'Sales', values: [0] }] },
  ]) assert.throws(() => parseMarkdownChart(JSON.stringify(chart)));
  for (const source of [
    'bar\nname,value\nx,"4',
    'bar\nname,value\nx,',
    'bar\nname,value\nx,0xFF',
    'bar\nname,value\nx,1,2',
    'bar\nname,value\nx,1,'.padEnd(50_000),
    'bar\nname,value\n' + 'é'.repeat(30_000),
  ]) assert.throws(() => parseMarkdownChart(source));
});
