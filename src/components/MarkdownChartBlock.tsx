import { useEffect, useMemo, useRef, useState } from 'react';
import { parseMarkdownChart } from '../lib/markdownCharts.ts';
import { renderMarkdownChart } from './markdownChartRenderer';
import type { MarkdownChart } from '../lib/markdownCharts.ts';
import './markdown-chart.css';

function ChartFigure({ definition }: { definition: MarkdownChart }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderError, setRenderError] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const name = definition.title || `${definition.type[0].toUpperCase()}${definition.type.slice(1)} chart`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      try {
        const next = renderMarkdownChart(canvas, definition);
        canvas.removeAttribute('data-export-pending');
        setRenderError(false);
        return next;
      } catch {
        canvas.removeAttribute('data-export-pending');
        setRenderError(true);
      }
    };
    let chart = draw();
    const theme = new MutationObserver(() => {
      chart?.destroy();
      chart = draw();
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      theme.disconnect();
      chart?.destroy();
    };
  }, [definition]);

  function downloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const background = getComputedStyle(canvas).getPropertyValue('--surface');
      const image = document.createElement('canvas');
      image.width = canvas.width;
      image.height = canvas.height;
      const context = image.getContext('2d');
      if (!context || !image.width || !image.height) throw new Error('Canvas is unavailable.');
      context.fillStyle = background;
      context.fillRect(0, 0, image.width, image.height);
      context.drawImage(canvas, 0, 0);
      const link = document.createElement('a');
      link.download = `${name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '_').slice(0, 120)}.png`;
      link.href = image.toDataURL('image/png');
      link.click();
      setDownloadError(false);
    } catch {
      setDownloadError(true);
    }
  }

  return (
    <figure className="markdown-chart">
      <div className="markdown-chart-plot" hidden={renderError}>
        <canvas ref={canvasRef} role="img" aria-label={name} data-export-pending="" />
      </div>
      {renderError && <p role="status">The chart could not be drawn. Its data is still available.</p>}
      <div className="markdown-chart-actions">
        <details>
          <summary>Chart data</summary>
          <div className="markdown-table-scroll" tabIndex={0} role="region" aria-label={`${name} data`}>
            <table>
              <caption>{name}</caption>
              <thead>
                <tr>
                  <th scope="col">{definition.type === 'scatter' ? 'X' : 'Label'}</th>
                  {definition.series.map(({ name: seriesName }) => <th key={seriesName} scope="col">{seriesName}</th>)}
                </tr>
              </thead>
              <tbody>
                {definition.labels.map((label, index) => (
                  <tr key={index}>
                    <th scope="row">{label}</th>
                    {definition.series.map(({ name: seriesName, values }) => <td key={seriesName}>{values[index]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        {!renderError && <button type="button" className="ghost-button" onClick={downloadPng}>Download PNG</button>}
        {downloadError && <p role="status">Could not download the chart image.</p>}
      </div>
    </figure>
  );
}

export default function MarkdownChartBlock({ source }: { source: string }) {
  const result = useMemo(() => {
    try {
      return { definition: parseMarkdownChart(source) };
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : 'Invalid chart definition.' };
    }
  }, [source]);

  return result.definition
    ? <ChartFigure key={source} definition={result.definition} />
    : <p className="diagram-error" role="status">Chart: {result.error}</p>;
}
