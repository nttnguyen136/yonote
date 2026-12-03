import {
  ArcElement, BarController, BarElement, CategoryScale, Chart, Colors,
  DoughnutController, Filler, Legend, LinearScale, LineController, LineElement,
  PieController, PointElement, RadarController, RadialLinearScale, ScatterController, Title, Tooltip,
} from 'chart.js';
import type { ChartTypeRegistry } from 'chart.js';
import type { MarkdownChart } from '../lib/markdownCharts.ts';

Chart.register(
  ArcElement, BarController, BarElement, CategoryScale, Colors,
  DoughnutController, Filler, Legend, LinearScale, LineController, LineElement,
  PieController, PointElement, RadarController, RadialLinearScale, ScatterController, Title, Tooltip,
);

type ChartData = (number | { x: number; y: number })[];

export function readChartColors(element: Element) {
  const computed = getComputedStyle(element);
  return {
    text: computed.getPropertyValue('--text').trim(),
    grid: computed.getPropertyValue('--border').trim(),
    background: computed.getPropertyValue('--surface').trim(),
  };
}

export function renderMarkdownChart(
  canvas: HTMLCanvasElement,
  definition: MarkdownChart,
  { text, grid }: ReturnType<typeof readChartColors>,
  responsive = true,
) {
  const { type, title, labels, series } = definition;
  const axis = { ticks: { color: text }, grid: { color: grid } };
  const circular = type === 'pie' || type === 'doughnut';
  return new Chart<keyof ChartTypeRegistry, ChartData>(canvas, {
    type: type === 'area' ? 'line' : type,
    data: {
      labels,
      datasets: series.map(({ name, values }) => ({
        label: name,
        data: type === 'scatter' ? values.map((y, index) => ({ x: Number(labels[index]), y })) : values,
        fill: type === 'area' ? 'origin' : false,
      })),
    },
    options: {
      color: text,
      animation: false,
      responsive,
      maintainAspectRatio: false,
      devicePixelRatio: responsive ? Math.min(window.devicePixelRatio || 1, 2) : 1,
      interaction: { mode: 'nearest', intersect: false },
      events: responsive ? ['mousemove', 'mouseout', 'click', 'touchstart', 'touchmove'] : [],
      scales: circular ? undefined : type === 'radar'
        ? { r: { ...axis, angleLines: { color: grid }, pointLabels: { color: text }, ticks: { color: text, showLabelBackdrop: false } } }
        : { x: axis, y: { ...axis, beginAtZero: type === 'bar' } },
      plugins: {
        legend: { display: circular || series.length > 1, labels: { color: text } },
        title: { display: Boolean(title), text: title, color: text },
      },
    },
  });
}

function encodeChartPng(context: CanvasRenderingContext2D, background: string): string {
  const { canvas } = context;
  context.save();
  context.globalCompositeOperation = 'destination-over';
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.restore();
  const png = canvas.toDataURL('image/png');
  if (!png.startsWith('data:image/png;')) throw new Error('Canvas is unavailable.');
  return png;
}

export function captureChartPng(source: HTMLCanvasElement, background: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  try {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable.');
    context.drawImage(source, 0, 0);
    return encodeChartPng(context, background);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function createChartSnapshot(definition: MarkdownChart, colors: ReturnType<typeof readChartColors>): string {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 380;
  try {
    const chart = renderMarkdownChart(canvas, definition, colors, false);
    return encodeChartPng(chart.ctx, colors.background);
  } finally {
    Chart.getChart(canvas)?.destroy();
    canvas.width = 0;
    canvas.height = 0;
  }
}
