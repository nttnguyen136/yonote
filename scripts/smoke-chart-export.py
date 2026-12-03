"""Check the Sprint 4 export regressions against a local YONOTE production preview."""

import argparse
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


def chart_name(index):
    return f"Review chart {index:02}"


def review_note():
    intro = r"""# Export review

> [!WARNING]
> Keep the backup and read the [warning guide](https://example.invalid/warning).

> [!TIP]
> Restore into a separate profile and read the [tip guide](https://example.invalid/tip).

Binomial: $\binom{n}{k}$. Fraction: $\frac{n}{k}$.
"""
    charts = []
    for index in range(1, 33):
        chart = {"type": "bar", "title": chart_name(index), "labels": ["First", "Second"],
                 "series": [{"name": "Count", "values": [index, index + 1]}]}
        charts.append(f"```chart\n{json.dumps(chart)}\n```")
    return intro + "\n\n".join(["", *charts])


def open_note(page, url):
    page.goto(url)
    page.get_by_role("button", name="Open Private Offline Mode").click()
    page.locator('input[aria-label="Import Markdown file"]').set_input_files({
        "name": "Export review.md", "mimeType": "text/markdown", "buffer": review_note().encode(),
    })
    charts = page.locator(".markdown-chart")
    expect(charts).to_have_count(32)
    expect(charts.first.locator("canvas")).to_be_visible()
    return charts


def live_plot_budget(charts):
    sizes = charts.locator("canvas").evaluate_all(
        "(canvases) => canvases.map(({width, height}) => width * height * 4)"
    )
    assert 0 < len(sizes) <= 6, sizes
    return len(sizes), round(sum(sizes) / (1024 * 1024), 2)


def check_export(page):
    with page.expect_download() as download:
        page.get_by_role("button", name="Export HTML").click()
    html = Path(download.value.path()).read_text(encoding="utf-8")

    page.evaluate("""() => {
      new MutationObserver((_records, observer) => {
        const frame = document.querySelector('iframe.note-print-frame');
        if (frame) {
          document.body.dataset.testPrintDocument = frame.srcdoc;
          observer.disconnect();
        }
      }).observe(document.body, { childList: true });
    }""")
    print_urls = []
    page.on("framenavigated", lambda frame: print_urls.append(frame.url))
    print_button = page.get_by_role("button", name="Print / Save PDF")
    print_button.click()
    expect(print_button).to_be_enabled(timeout=30_000)
    assert "about:srcdoc" in print_urls
    assert page.locator("body").get_attribute("data-test-print-document") == html
    return html


def check_document(document, html):
    document.set_content(html)
    for kind in ("warning", "tip"):
        callout = document.locator(f"aside.markdown-callout-{kind}")
        expect(callout.locator(".markdown-callout-title")).to_have_text(kind.capitalize())
        expect(callout.get_by_role("link", name=f"{kind} guide")).to_have_attribute(
            "href", f"https://example.invalid/{kind}"
        )
    expect(document.get_by_text("Keep the backup", exact=False)).to_be_visible()
    expect(document.get_by_text("Restore into a separate profile", exact=False)).to_be_visible()
    fractions = document.locator("math mfrac")
    expect(fractions).to_have_count(2)
    expect(fractions.first).to_have_attribute("linethickness", "0px")
    assert fractions.last.get_attribute("linethickness") != "0px"
    images = document.locator(".markdown-chart img")
    expect(images).to_have_count(32)
    assert images.evaluate_all("(images) => images.map(image => image.alt)") == [
        chart_name(index) for index in range(1, 33)
    ]
    assert images.evaluate_all("(images) => images.every(image => image.naturalWidth === 760)")
    expect(document.locator("canvas, script")).to_have_count(0)

    with TemporaryDirectory() as output:
        pdf = Path(output) / "chart-export.pdf"
        document.pdf(path=pdf)
        text = subprocess.check_output(["pdftotext", str(pdf), "-"], text=True)
        for phrase in ("Warning", "Keep the backup", "Tip", "Restore into a separate profile",
                       "Binomial", "Fraction", chart_name(32)):
            assert phrase in text, phrase


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:3000/")
    parser.add_argument("--chromium", help="Path to Chromium. Defaults to Playwright's Chromium.")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium)
        desktop = browser.new_context(viewport={"width": 1280, "height": 900}, device_scale_factor=2)
        page = desktop.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        charts = open_note(page, args.url)
        initial = live_plot_budget(charts)
        last_plot = charts.last.locator(".markdown-chart-plot")
        last_plot.evaluate("(element) => element.scrollIntoView({block: 'center'})")
        expect(last_plot.locator("canvas")).to_be_visible()
        expect(charts.first.locator("canvas")).to_have_count(0)
        after_scroll = live_plot_budget(charts)
        html = check_export(page)
        assert not errors, errors

        detached = browser.new_context(offline=True)
        check_document(detached.new_page(), html)

        mobile = browser.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark",
                                     is_mobile=True, has_touch=True, device_scale_factor=2)
        phone = mobile.new_page()
        charts = open_note(phone, args.url)
        assert charts.first.locator("canvas").bounding_box()["width"] <= 390
        live_plot_budget(charts)
        browser.close()
        print(f"Live canvases and estimated MiB at DPR 2: {initial} on open, {after_scroll} after scroll.")
        print("All 32 charts, both callouts and both fraction styles verified in the export.")


if __name__ == "__main__":
    main()
