import { useEffect, useMemo, useRef, useState } from 'react';
import { parseMarkdownChart } from '../lib/markdownCharts.ts';
import { captureChartPng, createChartSnapshot, readChartColors, renderMarkdownChart } from './markdownChartRenderer';
import type { MarkdownChart } from '../lib/markdownCharts.ts';
import './markdown-chart.css';

function ChartCanvas({ definition, name }: { definition: MarkdownChart; name: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      try {
        const chart = renderMarkdownChart(canvas, definition, readChartColors(canvas));
        setRenderError(false);
        return chart;
      } catch {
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
      if (!canvas.isConnected) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [definition]);

  return (
    <>
      <canvas ref={canvasRef} role="img" aria-label={name} hidden={renderError} />
      {renderError && <p role="status">The chart could not be drawn. Its data is still available.</p>}
    </>
  );
}

function ChartFigure({ definition, source }: { definition: MarkdownChart; source: string }) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const name = definition.title || `${definition.type[0].toUpperCase()}${definition.type.slice(1)} chart`;

  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setNearViewport(entry.isIntersecting);
    }, { root: plot.closest('.preview-scroll'), rootMargin: '300px 0px' });
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);

  function downloadPng() {
    const plot = plotRef.current;
    if (!plot) return;
    try {
      const link = document.createElement('a');
      link.download = `${name.replace(/[\\/:*?"<>|\p{Cc}]/gu, '_').slice(0, 120)}.png`;
      const colors = readChartColors(plot);
      const canvas = plot.querySelector('canvas:not([hidden])');
      link.href = canvas instanceof HTMLCanvasElement && canvas.width && canvas.height
        ? captureChartPng(canvas, colors.background)
        : createChartSnapshot(definition, colors);
      link.click();
      setDownloadError(false);
    } catch {
      setDownloadError(true);
    }
  }

  return (
    <figure className="markdown-chart">
      <div className="markdown-chart-plot" ref={plotRef} data-chart-source={source} data-chart-label={name}>
        {nearViewport && <ChartCanvas definition={definition} name={name} />}
      </div>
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
        <button type="button" className="ghost-button" onClick={downloadPng}>Download PNG</button>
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
    ? <ChartFigure key={source} definition={result.definition} source={source} />
    : <p className="diagram-error" role="status">Chart: {result.error}</p>;
}
