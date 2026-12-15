#!/usr/bin/env python3
"""
ArixAI 5-Stage Design Compiler — Stage 5 Closed-Loop Render-Inspect-Repair CLI
Converts any .pptx to PDF via LibreOffice headless, renders every slide to PNG
via pypdfium2, and inspects every slide with Gemini Vision against the 5-point
binary defect rubric:
  1. text_truncated_or_clipped
  2. shape_or_border_overlap
  3. low_contrast_unreadable
  4. duplicate_token_or_bad_wrap
  5. image_topic_mismatch

Usage:
  python3 scripts/vlm-qa-compiler.py input.pptx [--out-dir ./qa_frames] [--topic "Deck Topic"]
"""

import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path


RUBRIC_PROMPT = """You are a strict Visual Quality Critic for consulting-grade 16:9 presentation slides.
Inspect the attached slide PNG (Slide {slide_num} of deck "{topic}").
Evaluate these 5 binary checks strictly:
1. text_truncated_or_clipped: Is any text cut off, overflowing its card, or truncated with "..."?
2. shape_or_border_overlap: Does any text overlap a border, badge, chart, or another shape?
3. low_contrast_unreadable: Is any text hard to read against its background or photo?
4. duplicate_token_or_bad_wrap: Are any step numbers duplicated (e.g. "01 01") or awkwardly wrapped?
5. image_topic_mismatch: If a photo is present, is it clearly unrelated to the slide's written topic?

Return strictly JSON:
{{
  "slideNumber": {slide_num},
  "passed": true,
  "text_truncated_or_clipped": false,
  "shape_or_border_overlap": false,
  "low_contrast_unreadable": false,
  "duplicate_token_or_bad_wrap": false,
  "image_topic_mismatch": false,
  "defects": []
}}"""


def convert_pptx_to_pdf(pptx_path: Path, work_dir: Path) -> Path:
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice:
        raise RuntimeError("LibreOffice (soffice) is required for headless PPTX rendering.")
    cmd = [soffice, "--headless", "--convert-to", "pdf", "--outdir", str(work_dir), str(pptx_path)]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if proc.returncode != 0:
        raise RuntimeError(f"LibreOffice conversion failed: {proc.stderr.strip()}")
    pdf_path = work_dir / f"{pptx_path.stem}.pdf"
    if not pdf_path.exists():
        raise RuntimeError(f"Expected PDF output not found at {pdf_path}")
    return pdf_path


def render_pdf_to_pngs(pdf_path: Path, out_dir: Path, scale: float = 2.0) -> list[Path]:
    import pypdfium2 as pdfium

    out_dir.mkdir(parents=True, exist_ok=True)
    for old_png in out_dir.glob("slide_*.png"):
        try: old_png.unlink()
        except OSError: pass
    doc = pdfium.PdfDocument(str(pdf_path))
    png_paths = []
    for idx in range(len(doc)):
        page = doc[idx]
        bitmap = page.render(scale=scale)
        pil_image = bitmap.to_pil()
        out_path = out_dir / f"slide_{idx + 1:02d}.png"
        pil_image.save(str(out_path), format="PNG")
        png_paths.append(out_path)
    return png_paths


def inspect_slide_with_gemini(png_path: Path, slide_num: int, topic: str, api_key: str, model: str) -> dict:
    with open(png_path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    payload = {
        "contents": [{
            "role": "user",
            "parts": [
                {"text": RUBRIC_PROMPT.format(slide_num=slide_num, topic=topic)},
                {"inline_data": {"mime_type": "image/png", "data": b64}},
            ],
        }],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 900,
            "responseMimeType": "application/json",
        },
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    raw = "".join(p.get("text", "") for p in (data.get("candidates") or [{}])[0].get("content", {}).get("parts", []))
    parsed = json.loads(raw)
    failed = any(
        bool(parsed.get(k))
        for k in (
            "text_truncated_or_clipped",
            "shape_or_border_overlap",
            "low_contrast_unreadable",
            "duplicate_token_or_bad_wrap",
            "image_topic_mismatch",
        )
    )
    parsed["slideNumber"] = slide_num
    parsed["passed"] = not failed
    return parsed


def main() -> int:
    parser = argparse.ArgumentParser(description="Render PPTX slides to PNG and inspect via Gemini Vision VLM Critic.")
    parser.add_argument("pptx", help="Path to .pptx file")
    parser.add_argument("--out-dir", default="", help="Directory to store rendered PNG frames")
    parser.add_argument("--topic", default="Presentation", help="Deck topic for image relevance check")
    parser.add_argument("--model", default=os.environ.get("GEMINI_PRESENTATION_MODEL", "gemini-2.5-flash"))
    parser.add_argument("--render-only", action="store_true", help="Only render PPTX -> PDF -> PNGs without calling Gemini API")
    args = parser.parse_args()

    pptx_path = Path(args.pptx).resolve()
    if not pptx_path.exists():
        print(json.dumps({"ok": False, "error": f"File not found: {pptx_path}"}))
        return 1

    with tempfile.TemporaryDirectory(prefix="arix_vlm_qa_") as tmp:
        tmp_dir = Path(tmp)
        pdf_path = convert_pptx_to_pdf(pptx_path, tmp_dir)
        out_dir = Path(args.out_dir).resolve() if args.out_dir else (pptx_path.parent / f"{pptx_path.stem}_frames")
        pngs = render_pdf_to_pngs(pdf_path, out_dir)

        api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or ""
        results = []
        if not args.render_only and api_key:
            for i, png in enumerate(pngs, start=1):
                try:
                    results.append(inspect_slide_with_gemini(png, i, args.topic, api_key, args.model))
                except Exception as exc:
                    results.append({"slideNumber": i, "passed": False, "error": str(exc)})

        report = {
            "ok": True,
            "pptx": str(pptx_path),
            "framesDir": str(out_dir),
            "slideCount": len(pngs),
            "frames": [str(p) for p in pngs],
            "vlmInspected": len(results),
            "failingSlides": [r["slideNumber"] for r in results if not r.get("passed", True)],
            "results": results,
        }
        print(json.dumps(report, indent=2))
    failing = [r["slideNumber"] for r in results if not r.get("passed", True)]
    return 1 if failing else 0


if __name__ == "__main__":
    sys.exit(main())
