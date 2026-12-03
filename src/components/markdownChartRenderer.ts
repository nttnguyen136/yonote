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

export function renderMarkdownChart(canvas: HTMLCanvasElement, definition: MarkdownChart) {
  const { type, title, labels, series } = definition;
  const computed = getComputedStyle(canvas);
  const text = computed.getPropertyValue('--text').trim();
  const grid = computed.getPropertyValue('--border').trim();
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
      maintainAspectRatio: false,
      devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      interaction: { mode: 'nearest', intersect: false },
      events: ['mousemove', 'mouseout', 'click', 'touchstart', 'touchmove'],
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
