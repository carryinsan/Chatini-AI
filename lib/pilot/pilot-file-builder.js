/**
 * Arix Pilot File Builder & Single-Extension Filename Sanitizer
 * (lib/pilot/pilot-file-builder.js)
 *
 * - Prevents double/corrupted extensions (e.g., ".pdf.pptx", ".txt.pdf") across all Pilot paths.
 * - Generates 100% standards-compliant, pure-ASCII multi-page PDF 1.4 documents so Android's
 *   text-based save_file(name, content) APK bridge writes real, openable .pdf files with
 *   ZERO binary corruption and ZERO APK updates required.
 * - Generates unique collision-free filenames so WhatsApp always attaches the exact new file.
 */

const KNOWN_EXTENSIONS_RE = /(?:\.(?:pdf|pptx|ppt|docx|doc|xlsx|xls|csv|tsv|json|html|htm|md|markdown|txt|zip|png|jpg|jpeg|svg|bin))+$/i;

/**
 * Strips all existing trailing file extensions (including compound ones like ".pdf.pptx")
 * and applies a single clean canonical extension.
 */
export function sanitizeFilename(rawName, desiredExt = 'pdf', fallbackStem = 'Arix_Deliverable') {
  const cleanExt = String(desiredExt || 'pdf')
    .toLowerCase()
    .replace(/^\.+/, '')
    .replace(/[^a-z0-9]/g, '') || 'pdf';

  let stem = String(rawName || '').trim();
  // Strip any directory components
  stem = stem.split(/[\\/]/).pop() || '';
  // Iteratively strip any trailing known extensions (handles .pdf.pptx, .txt.pdf, etc.)
  stem = stem.replace(KNOWN_EXTENSIONS_RE, '').trim();
  // Clean unsafe filesystem characters while keeping readable underscores/hyphens
  stem = stem
    .replace(/[^a-zA-Z0-9\s_-]+/g, ' ')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 52);

  if (!stem) stem = fallbackStem;
  return `${stem}.${cleanExt}`;
}

/**
 * Generates a unique, collision-free single-extension filename (e.g. Current_Affairs_1520_a4f2.pdf)
 * so Android storage lookup / WhatsApp attachment can NEVER confuse it with an older file.
 */
export function buildUniqueFilename(topicOrTitle, desiredExt = 'pdf', fallbackStem = 'Arix_Report') {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6);
  const base = sanitizeFilename(topicOrTitle, desiredExt, fallbackStem).replace(/\.[^.]+$/, '');
  const trimmedBase = base.slice(0, 38).replace(/[_-]+$/, '') || fallbackStem;
  const cleanExt = String(desiredExt || 'pdf').toLowerCase().replace(/^\.+/, '').replace(/[^a-z0-9]/g, '') || 'pdf';
  return `${trimmedBase}_${hh}${mm}_${rand}.${cleanExt}`;
}

/**
 * Transliterates Unicode punctuation/symbols to clean printable ASCII (0x20-0x7E)
 * so the PDF stream is 100% pure ASCII and identical in UTF-8 and binary byte streams.
 */
function toCleanAscii(str) {
  return String(str || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u2022\u25CF\u25AA\u25E6]/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/\u20AC/g, 'EUR ')
    .replace(/\u00A3/g, 'GBP ')
    .replace(/\u00B0/g, ' deg ')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2713|\u2714/g, '[OK]')
    .replace(/[^\x09\x0A\x20-\x7E]/g, ' ');
}

function pdfEscape(str) {
  return toCleanAscii(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text, maxChars = 84) {
  const words = toCleanAscii(text).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (w.length > maxChars) {
      if (cur) { lines.push(cur); cur = ''; }
      for (let i = 0; i < w.length; i += maxChars) {
        const seg = w.slice(i, i + maxChars);
        if (i + maxChars < w.length) lines.push(seg);
        else cur = seg;
      }
    } else if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function stripInlineMarkdown(line) {
  return String(line || '')
    .replace(/\*\*\*(.*?)\*\*\*/g, '$1')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .trim();
}

/**
 * Builds a complete, standards-compliant, multi-page PDF 1.4 document from Markdown text.
 * Uses pure ASCII bytes so Android save_file(name, content) saves a 100% valid openable .pdf.
 */
export function buildRealAsciiPdf(title, markdownBody, sources = []) {
  const cleanTitle = stripInlineMarkdown(title || 'Arix Research Report').slice(0, 120) || 'Arix Research Report';
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  // Convert markdown into structured styled lines: { font: 'F1'|'F2', size, color, text, indent, gapBefore, gapAfter, rule }
  const blocks = [];
  // Title header block
  for (const tLine of wrapText(cleanTitle, 52)) {
    blocks.push({ font: 'F2', size: 18, color: '0.09 0.21 0.48', text: tLine, indent: 0, gapBefore: 0, gapAfter: 6 });
  }
  blocks.push({ font: 'F1', size: 9.5, color: '0.39 0.45 0.55', text: `Prepared by Arix AI  |  ${dateStr}`, indent: 0, gapBefore: 2, gapAfter: 10, rule: true });

  const rawLines = toCleanAscii(markdownBody || '').split('\n');
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      blocks.push({ spacer: 6 });
      continue;
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push({ spacer: 4, rule: true });
      continue;
    }
    const h1 = trimmed.match(/^#\s+(.+)$/);
    if (h1) {
      const txt = stripInlineMarkdown(h1[1]);
      if (txt.toLowerCase() !== cleanTitle.toLowerCase()) {
        for (const l of wrapText(txt, 58)) {
          blocks.push({ font: 'F2', size: 15, color: '0.09 0.21 0.48', text: l, indent: 0, gapBefore: 10, gapAfter: 4 });
        }
      }
      continue;
    }
    const h2 = trimmed.match(/^##\s+(.+)$/);
    if (h2) {
      for (const l of wrapText(stripInlineMarkdown(h2[1]), 66)) {
        blocks.push({ font: 'F2', size: 13, color: '0.12 0.25 0.54', text: l, indent: 0, gapBefore: 10, gapAfter: 4 });
      }
      continue;
    }
    const h3 = trimmed.match(/^###+\s+(.+)$/);
    if (h3) {
      for (const l of wrapText(stripInlineMarkdown(h3[1]), 72)) {
        blocks.push({ font: 'F2', size: 11.5, color: '0.15 0.20 0.28', text: l, indent: 0, gapBefore: 7, gapAfter: 3 });
      }
      continue;
    }
    const bullet = trimmed.match(/^[-*+]\s+(.+)$/);
    if (bullet) {
      const wrapped = wrapText(stripInlineMarkdown(bullet[1]), 78);
      wrapped.forEach((l, idx) => {
        blocks.push({
          font: 'F1',
          size: 10.5,
          color: '0.10 0.12 0.16',
          text: idx === 0 ? `-  ${l}` : `   ${l}`,
          indent: 12,
          gapBefore: idx === 0 ? 2 : 0,
          gapAfter: idx === wrapped.length - 1 ? 3 : 1
        });
      });
      continue;
    }
    const numbered = trimmed.match(/^(\d+\.)\s+(.+)$/);
    if (numbered) {
      const wrapped = wrapText(stripInlineMarkdown(numbered[2]), 76);
      wrapped.forEach((l, idx) => {
        blocks.push({
          font: 'F1',
          size: 10.5,
          color: '0.10 0.12 0.16',
          text: idx === 0 ? `${numbered[1]} ${l}` : `   ${l}`,
          indent: 10,
          gapBefore: idx === 0 ? 2 : 0,
          gapAfter: idx === wrapped.length - 1 ? 3 : 1
        });
      });
      continue;
    }
    // Table row or blockquote or normal paragraph
    const cleanLine = stripInlineMarkdown(trimmed.replace(/^>\s*/, '').replace(/^\|/, '').replace(/\|$/, '').replace(/\|/g, ' | '));
    if (!cleanLine || /^[\s|:-]+$/.test(cleanLine)) continue;
    const wrapped = wrapText(cleanLine, 84);
    wrapped.forEach((l, idx) => {
      blocks.push({
        font: 'F1',
        size: 10.5,
        color: '0.10 0.12 0.16',
        text: l,
        indent: 0,
        gapBefore: 0,
        gapAfter: idx === wrapped.length - 1 ? 4 : 2
      });
    });
  }

  // Append verified sources bibliography if provided
  if (Array.isArray(sources) && sources.length > 0) {
    blocks.push({ spacer: 10, rule: true });
    blocks.push({ font: 'F2', size: 12.5, color: '0.12 0.25 0.54', text: 'Verified Sources', indent: 0, gapBefore: 6, gapAfter: 5 });
    sources.slice(0, 20).forEach((s, i) => {
      const label = stripInlineMarkdown(s?.title || s?.url || `Source ${i + 1}`);
      const url = String(s?.url || '').trim();
      const line = url ? `${i + 1}. ${label} - ${url}` : `${i + 1}. ${label}`;
      for (const wl of wrapText(line, 82)) {
        blocks.push({ font: 'F1', size: 9, color: '0.28 0.33 0.41', text: wl, indent: 6, gapBefore: 0, gapAfter: 2 });
      }
    });
  }

  // Paginate onto Letter/A4 pages (612 x 792 pt, margins 54 pt)
  const PAGE_W = 612;
  const PAGE_H = 792;
  const MARGIN_X = 54;
  const TOP_Y = 738;
  const BOTTOM_Y = 62;

  const pages = [];
  let curOps = [];
  let y = TOP_Y;

  const flushPage = () => {
    if (curOps.length > 0) {
      pages.push(curOps);
      curOps = [];
    }
    y = TOP_Y;
  };

  for (const b of blocks) {
    if (b.spacer) {
      y -= b.spacer;
      if (b.rule && y > BOTTOM_Y + 10) {
        curOps.push(`0.82 0.85 0.90 RG 0.7 w ${MARGIN_X} ${y.toFixed(1)} m ${(PAGE_W - MARGIN_X).toFixed(1)} ${y.toFixed(1)} l S`);
        y -= 6;
      }
      if (y < BOTTOM_Y) flushPage();
      continue;
    }

    const lineHeight = (b.size || 10.5) * 1.32;
    const needed = (b.gapBefore || 0) + lineHeight + (b.gapAfter || 0) + (b.rule ? 8 : 0);
    if (y - needed < BOTTOM_Y && curOps.length > 0) {
      flushPage();
    }
    y -= (b.gapBefore || 0);
    const x = MARGIN_X + (b.indent || 0);
    const drawY = y - (b.size || 10.5);
    curOps.push(`${b.color || '0.1 0.1 0.1'} rg BT /${b.font || 'F1'} ${(b.size || 10.5).toFixed(1)} Tf ${x.toFixed(1)} ${drawY.toFixed(1)} Td (${pdfEscape(b.text)}) Tj ET`);
    y -= lineHeight;
    if (b.rule) {
      y -= 3;
      curOps.push(`0.78 0.82 0.89 RG 0.8 w ${MARGIN_X} ${y.toFixed(1)} m ${(PAGE_W - MARGIN_X).toFixed(1)} ${y.toFixed(1)} l S`);
      y -= 5;
    }
    y -= (b.gapAfter || 0);
  }
  if (curOps.length > 0 || pages.length === 0) {
    pages.push(curOps);
  }

  // Add subtle page footer to each page
  const totalPages = pages.length;
  pages.forEach((ops, idx) => {
    const footer = `Arix AI  |  Page ${idx + 1} of ${totalPages}`;
    ops.push(`0.55 0.60 0.68 rg BT /F1 8.5 Tf ${MARGIN_X} 34 Td (${pdfEscape(footer)}) Tj ET`);
  });

  // Assemble PDF 1.4 objects:
  // 1: Catalog, 2: Pages, 3: Helvetica (F1), 4: Helvetica-Bold (F2),
  // 5..: alternating Page & Content Stream objects
  const objects = [];
  const pageObjNums = [];

  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(''); // placeholder for Pages object (index 1 -> obj 2)
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  for (const ops of pages) {
    const contentStr = ops.join('\n') + '\n';
    const contentObjNum = objects.length + 1;
    objects.push(`<< /Length ${contentStr.length} >>\nstream\n${contentStr}endstream`);
    const pageObjNum = objects.length + 1;
    pageObjNums.push(pageObjNum);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`);
  }

  objects[1] = `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>`;

  // Write exact byte offsets for xref
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return pdf;
}

/**
 * Converts a structured Arix Slides Studio deck into a clean Markdown presentation handout
 * and compiles it to a real ASCII PDF (for reliable Android save_file + WhatsApp sharing).
 */
export function buildSlidesPdf(deck) {
  const title = String(deck?.title || deck?.metadata?.title || 'Arix Presentation Deck').trim();
  const subtitle = String(deck?.subtitle || deck?.metadata?.subtitle || '').trim();
  const slides = Array.isArray(deck?.slides) ? deck.slides : [];
  const mdParts = [];
  if (subtitle) mdParts.push(subtitle, '');
  slides.forEach((s, idx) => {
    const heading = s?.title || s?.headline || `Slide ${idx + 1}`;
    mdParts.push(`## Slide ${idx + 1}: ${heading}`);
    if (s?.kicker || s?.subtitle) mdParts.push(String(s.kicker || s.subtitle));
    if (Array.isArray(s?.metrics) && s.metrics.length) {
      for (const m of s.metrics) {
        mdParts.push(`- ${m.label || 'Metric'}: ${m.value || ''}${m.note ? ` (${m.note})` : ''}`);
      }
    }
    const bullets = Array.isArray(s?.bullets) ? s.bullets : (Array.isArray(s?.points) ? s.points : []);
    for (const b of bullets) {
      const txt = typeof b === 'string' ? b : (b?.text || b?.title || '');
      if (txt) mdParts.push(`- ${txt}`);
    }
    if (s?.body && typeof s.body === 'string') mdParts.push(s.body);
    if (s?.speakerNotes) mdParts.push(`Notes: ${s.speakerNotes}`);
    mdParts.push('');
  });
  return buildRealAsciiPdf(title, mdParts.join('\n'), []);
}
