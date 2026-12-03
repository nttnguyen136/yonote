# Charts and document export

Add a fenced block with the language `chart` in any Markdown note. The chart renders locally in Preview and on Public Shares. Hover or tap the plot for tooltips, open **Chart data** for the accessible table, or choose **Download PNG**. Open the table with Enter and focus its scroll region with Tab. Preview renders plots near the visible area. Document exports include charts throughout the note, in order.

## CSV

The first line names the chart type. The next row names the label column and each numeric series. Use double quotes around fields that contain commas or line breaks, and double a quote inside a quoted field.

~~~markdown
```chart
bar
Quarter,"Revenue, net",Cost
Q1,120,85
Q2,150,100
Q3,140,90
```
~~~

## JSON

Use JSON when you need a title. Each series has one value per label.

~~~markdown
```chart
{
  "type": "scatter",
  "title": "Hours studied and practice scores",
  "labels": ["1", "2", "4"],
  "series": [{ "name": "Practice score", "values": [62, 71, 90] }]
}
```
~~~

| Type | Example usage |
| --- | --- |
| `bar` | Compare revenue and cost by quarter using the CSV above. |
| `line` | Change the CSV type to `line` for trends over the labels. |
| `area` | Use `area` to shade the space between each line and zero. |
| `scatter` | Use numeric X coordinates in the first column or as JSON label strings, then supply Y values as in the JSON above. |
| `pie`, `doughnut` | Use a single series such as `Rent,900`, `Food,300`, `Other,200` below a `Category,Amount` header. Values must be non-negative with a positive total. |
| `radar` | Compare series across at least three metrics, such as speed, accuracy, and consistency. |

Each chart accepts up to 48 KiB of source, 100 data rows/labels, six uniquely named series, 120 characters per label, series name, or title, and finite numbers between −10¹² and 10¹². JSON series values must be numbers. For CSV, use a period as the decimal separator.

## HTML and PDF

Open **Preview** for a note or Cloud Mode Local Preview. **Export HTML** downloads a standalone document. **Print / Save PDF** opens the browser print dialog. Select its PDF destination for a PDF file. Export reads the current preview, including edits already visible there.

The document includes Markdown text, GitHub callouts, tables, open outlines and chart data, checklist marks, native MathML equations, Mermaid images, PlantUML previews, chart PNGs, and previews of supported local image attachments. PlantUML and attachment images are rasterized at up to 1,600 px on the longest side. Animated attachments become a still image. Non-image attachments and other note images appear as labels. Mermaid and chart snapshots retain the preview theme. Absolute web/email links and in-document links are clickable. The document has embedded styles, no scripts, and a policy that limits automatic image loading to data embedded in the file.

The export limit is 24 MiB per note. If a diagram or attachment is still rendering, give it time and retry. MathML layout, page size, and the PDF destination depend on the browser. For editable source, use Markdown export. For full attachment bytes, use the Private Offline workspace backup or ZIP export.
