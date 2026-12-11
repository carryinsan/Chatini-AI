// ============================================================================
// ARIXAI FAILSAFE SERVER-SIDE 16:9 PPTX EXPORTER — V10 (OOXML 2.5)
// Pure Node zero-dependency OOXML 16:9 (.pptx) generator used as the automatic
// failsafe fallback whenever browser-side PptxGenJS cannot complete an export.
// Features:
// - Crisp White (#FFFFFF) default canvas unless user requested dark/custom bg
// - Strict Surface-Background Harmony Guard (ZERO black boxes on white slides)
// - Non-removable ArixAI watermark locked inside Slide Master (slideMaster1.xml)
// - Spec-compliant 16:9 widescreen (13.333" x 7.5" / 12192000x6858000 EMU)
// - Native editable PowerPoint shapes, tables, all V5 archetypes, primary +
//   secondary embedded images, and speaker notes.
// ============================================================================
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf, { level: 6 });
    const crc = crc32(rawBuf);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(compBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);

    localParts.push(lh, nameBuf, compBuf);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compBuf.length, 20);
    cd.writeUInt32LE(rawBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);

    centralParts.push(cd, nameBuf);
    offset += lh.length + nameBuf.length + compBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

const SUP_MAP = { '0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','=':'⁼','(':'⁽',')':'⁾','n':'ⁿ','i':'ⁱ','x':'ˣ' };
const SUB_MAP = { '0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋','a':'ₐ','e':'ₑ','i':'ᵢ','n':'ₙ','o':'ₒ','x':'ₓ' };
function formatMathText(raw) {
  let s = String(raw ?? '');
  s = s.replace(/\$\$([\s\S]*?)\$\$/g, '$1').replace(/\\\(([\s\S]*?)\\\)/g, '$1').replace(/\$([^$\n]{1,120})\$/g, '$1');
  s = s.replace(/\\times\b/g, '×').replace(/\\cdot\b/g, '·').replace(/\\pm\b/g, '±').replace(/\\approx\b/g, '≈')
       .replace(/\\leq\b/g, '≤').replace(/\\geq\b/g, '≥').replace(/\\neq\b/g, '≠').replace(/\\infty\b/g, '∞')
       .replace(/\\odot\b/g, '☉').replace(/\\alpha\b/g, 'α').replace(/\\beta\b/g, 'β').replace(/\\Delta\b/g, 'Δ').replace(/\\pi\b/g, 'π');
  s = s.replace(/(\d(?:\.\d+)?)\s*[xX*]\s*10\^\{?([+-]?\d+)\}?/g, (_, c, e) => c + ' × 10' + e.split('').map(k => SUP_MAP[k] || k).join(''));
  s = s.replace(/\^\{([^{}]{1,10})\}/g, (_, e) => e.split('').map(k => SUP_MAP[k] || k).join(''));
  s = s.replace(/\^([+-]?\d+|[nxi])\b/g, (_, e) => e.split('').map(k => SUP_MAP[k] || k).join(''));
  s = s.replace(/([A-Za-z])_(\d{1,3})/g, (_, b, sub) => b + sub.split('').map(k => SUB_MAP[k] || k).join(''));
  return s;
}

function xmlEsc(str) {
  return formatMathText(str)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hexNoHash(color, fallback = 'FFFFFF') {
  const c = String(color || '').replace(/^#/, '').trim();
  return /^[0-9a-fA-F]{6}$/.test(c) ? c.toUpperCase() : fallback;
}

function relLuminance(hex) {
  const h = hexNoHash(hex, 'FFFFFF');
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(h1, h2) {
  const l1 = relLuminance(h1);
  const l2 = relLuminance(h2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function ensureReadableHex(fgHex, bgHex, minRatio = 4.6) {
  const fg = hexNoHash(fgHex, '0F172A');
  const bg = hexNoHash(bgHex, 'FFFFFF');
  if (contrastRatio(fg, bg) >= minRatio) return fg;
  return relLuminance(bg) > 0.45 ? '0F172A' : 'F8FAFC';
}

/**
 * Strict Surface-Background Harmony Guard:
 * Defaults to crisp pure white (#FFFFFF) with soft porcelain cards (#F8FAFC)
 * and guarantees ZERO dark/black boxes on white slides and ZERO white boxes on dark slides.
 */
export function normalizeExportPalette(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const bg = hexNoHash(p.bg, 'FFFFFF');
  const bgLum = relLuminance(bg);
  const isLight = p.mode ? (p.mode === 'light' || bgLum > 0.45) : (bgLum > 0.45);

  let surf = hexNoHash(p.surface, isLight ? 'F8FAFC' : '111A2E');
  const surfLum = relLuminance(surf);
  if (isLight && surfLum < 0.85) {
    surf = bg === 'FFFFFF' ? 'F8FAFC' : 'FFFFFF';
  } else if (!isLight && surfLum > 0.22) {
    surf = '111A2E';
  }

  let surfAlt = hexNoHash(p.surfaceAlt, isLight ? 'F1F5F9' : '17233D');
  const surfAltLum = relLuminance(surfAlt);
  if (isLight && surfAltLum < 0.78) {
    surfAlt = 'F1F5F9';
  } else if (!isLight && surfAltLum > 0.28) {
    surfAlt = '17233D';
  }

  const ink = ensureReadableHex(p.ink || (isLight ? '0F172A' : 'F8FAFC'), bg, 6.5);
  const muted = ensureReadableHex(p.muted || (isLight ? '475569' : 'CBD5E1'), bg, 4.6);
  const surfInk = ensureReadableHex(ink, surf, 6.0);
  const surfMuted = ensureReadableHex(muted, surf, 4.5);

  let accent = hexNoHash(p.a, isLight ? '2563EB' : '38BDF8');
  if (contrastRatio(accent, bg) < 3.1) accent = isLight ? '1D4ED8' : '38BDF8';
  let accentB = hexNoHash(p.b, isLight ? '0F766E' : 'A78BFA');
  if (contrastRatio(accentB, bg) < 3.0) accentB = isLight ? '0F766E' : 'A78BFA';
  let accentC = hexNoHash(p.c, isLight ? 'B45309' : '34D399');
  if (contrastRatio(accentC, bg) < 3.0) accentC = isLight ? 'B45309' : '34D399';

  const border = isLight ? 'E2E8F0' : '27344E';
  return {
    isLight,
    bg,
    surf,
    surfAlt,
    ink,
    muted,
    surfInk,
    surfMuted,
    accent,
    accentB,
    accentC,
    border,
    headFace: p.headingFont || 'Segoe UI',
    bodyFace: p.bodyFont || 'Segoe UI',
    texture: p.texture || p.motif || (isLight ? 'clean-matte' : 'silk-aurora')
  };
}

function buildTextBoxXml(id, name, x, y, cx, cy, paragraphs, fillHex = null, strokeHex = null, fontFace = 'Segoe UI', defaultColor = '0F172A') {
  const fillXml = fillHex
    ? `<a:solidFill><a:srgbClr val="${hexNoHash(fillHex)}"/></a:solidFill>`
    : '<a:noFill/>';
  const lineXml = strokeHex
    ? `<a:ln w="9525"><a:solidFill><a:srgbClr val="${hexNoHash(strokeHex)}"/></a:solidFill></a:ln>`
    : '<a:ln><a:noFill/></a:ln>';
  const pXml = paragraphs.map(p => {
    const size = Math.round((p.fontSize || 14) * 100);
    const color = hexNoHash(p.color || defaultColor);
    const bold = p.bold ? ' b="1"' : '';
    const italic = p.italic ? ' i="1"' : '';
    const align = p.align || 'l';
    const face = p.fontFace || fontFace || 'Segoe UI';
    const bulletXml = p.bullet ? '<a:buChar char="•"/>' : '<a:buNone/>';
    const spcAft = p.spaceAfter ? `<a:spcAft><a:spcPts val="${Math.round(p.spaceAfter * 100)}"/></a:spcAft>` : '';
    return `<a:p><a:pPr algn="${align}" marL="${p.bullet ? 228600 : 0}" indent="${p.bullet ? -171450 : 0}">${spcAft}${bulletXml}</a:pPr><a:r><a:rPr lang="en-US" sz="${size}"${bold}${italic} dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="${xmlEsc(face)}"/></a:rPr><a:t>${xmlEsc(p.text || '')}</a:t></a:r></a:p>`;
  }).join('');

  return `<p:sp>
    <p:nvSpPr><p:cNvPr id="${id}" name="${xmlEsc(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
    <p:spPr>
      <a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(cx)}" cy="${Math.round(cy)}"/></a:xfrm>
      <a:prstGeom prst="${fillHex ? 'roundRect' : 'rect'}">${fillHex ? '<a:avLst><a:gd name="adj" fmla="val 4000"/></a:avLst>' : '<a:avLst/>'}</a:prstGeom>
      ${fillXml}
      ${lineXml}
    </p:spPr>
    <p:txBody>
      <a:bodyPr wrap="square" lIns="114300" tIns="76200" rIns="114300" bIns="76200" anchor="t"/>
      <a:lstStyle/>
      ${pXml || '<a:p><a:endParaRPr lang="en-US"/></a:p>'}
    </p:txBody>
  </p:sp>`;
}

function buildRectXml(id, name, x, y, cx, cy, fillHex, strokeHex = null, rounded = false) {
  const lineXml = strokeHex
    ? `<a:ln w="9525"><a:solidFill><a:srgbClr val="${hexNoHash(strokeHex)}"/></a:solidFill></a:ln>`
    : '<a:ln><a:noFill/></a:ln>';
  return `<p:sp>
    <p:nvSpPr><p:cNvPr id="${id}" name="${xmlEsc(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
    <p:spPr>
      <a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(cx)}" cy="${Math.round(cy)}"/></a:xfrm>
      <a:prstGeom prst="${rounded ? 'roundRect' : 'rect'}">${rounded ? '<a:avLst><a:gd name="adj" fmla="val 4000"/></a:avLst>' : '<a:avLst/>'}</a:prstGeom>
      <a:solidFill><a:srgbClr val="${hexNoHash(fillHex)}"/></a:solidFill>
      ${lineXml}
    </p:spPr>
  </p:sp>`;
}

function buildPicXml(id, name, rId, x, y, cx, cy) {
  return `<p:pic>
    <p:nvPicPr>
      <p:cNvPr id="${id}" name="${xmlEsc(name)}"/>
      <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>
      <p:nvPr/>
    </p:nvPicPr>
    <p:blipFill>
      <a:blip r:embed="${rId}"/>
      <a:stretch><a:fillRect/></a:stretch>
    </p:blipFill>
    <p:spPr>
      <a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(cx)}" cy="${Math.round(cy)}"/></a:xfrm>
      <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 4000"/></a:avLst></a:prstGeom>
    </p:spPr>
  </p:pic>`;
}

function buildNativeTableXml(id, x, y, cx, cy, headers, rows, pal) {
  const cols = Math.max(1, headers.length);
  const colW = Math.round(cx / cols);
  const rowCount = 1 + Math.min(rows.length, 6);
  const rowH = Math.round(cy / rowCount);
  const gridCols = Array.from({ length: cols }, () => `<a:gridCol w="${colW}"/>`).join('');
  const hdrFg = ensureReadableHex('FFFFFF', pal.accent, 4.5);

  const makeCell = (text, bgHex, fgHex, bold) => `<a:tc>
    <a:txBody><a:bodyPr lIns="91440" rIns="91440" tIns="54864" bIns="54864" anchor="ctr"/><a:lstStyle/>
      <a:p><a:r><a:rPr lang="en-US" sz="${bold ? 1200 : 1100}"${bold ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${fgHex}"/></a:solidFill><a:latin typeface="${xmlEsc(pal.bodyFace)}"/></a:rPr><a:t>${xmlEsc(text)}</a:t></a:r></a:p>
    </a:txBody>
    <a:tcPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill></a:tcPr>
  </a:tc>`;

  const hdrRow = `<a:tr h="${rowH}">${headers.map(h => makeCell(h, pal.accent, hdrFg, true)).join('')}</a:tr>`;
  const bodyRows = rows.slice(0, 6).map((r, rIdx) => {
    const rBg = rIdx % 2 === 1 ? pal.surfAlt : pal.surf;
    const cells = (Array.isArray(r) ? r : [r]).slice(0, cols);
    while (cells.length < cols) cells.push('');
    return `<a:tr h="${rowH}">${cells.map((c, ci) => makeCell(c, rBg, ci === 0 ? ensureReadableHex(pal.ink, rBg, 6.0) : ensureReadableHex(pal.muted, rBg, 4.5), ci === 0)).join('')}</a:tr>`;
  }).join('');

  return `<p:graphicFrame>
    <p:nvGraphicFramePr><p:cNvPr id="${id}" name="ComparisonTable"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>
    <p:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(cx)}" cy="${Math.round(cy)}"/></p:xfrm>
    <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">
      <a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${gridCols}</a:tblGrid>${hdrRow}${bodyRows}</a:tbl>
    </a:graphicData></a:graphic>
  </p:graphicFrame>`;
}

/**
 * Builds the NON-REMOVABLE ArixAI watermark shapes embedded inside slideMaster1.xml.
 * Locked with full OOXML spLocks (noSelect, noMove, noResize, noTextEdit, noGrp)
 * so slides inherit it permanently via showMasterSp="1" and users cannot accidentally
 * click, move, or delete it on normal slides.
 */
function buildMasterWatermarkShapesXml(pal) {
  const W = 12192000;
  const H = 6858000;
  const markColor = pal.isLight ? '64748B' : '94A3B8';
  const pillFill = pal.isLight ? 'F1F5F9' : '111A2E';
  const pillBorder = pal.isLight ? 'CBD5E1' : '334155';
  const lockAttrs = 'noGrp="1" noRot="1" noChangeAspect="1" noMove="1" noResize="1" noEditPoints="1" noAdjustHandles="1" noChangeArrowheads="1" noChangeShapeType="1" noTextEdit="1" noSelect="1"';

  // 1. Subtle locked bottom-left ArixAI brand badge (non-removable on every slide)
  const badge = `<p:sp>
    <p:nvSpPr>
      <p:cNvPr id="901" name="ArixAI_Locked_Watermark_Badge"/>
      <p:cNvSpPr txBox="1"><a:spLocks ${lockAttrs}/></p:cNvSpPr>
      <p:nvPr userDrawn="1"/>
    </p:nvSpPr>
    <p:spPr>
      <a:xfrm><a:off x="480000" y="${H - 395000}"/><a:ext cx="1920000" cy="255000"/></a:xfrm>
      <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 50000"/></a:avLst></a:prstGeom>
      <a:solidFill><a:srgbClr val="${pillFill}"><a:alpha val="82000"/></a:srgbClr></a:solidFill>
      <a:ln w="6350"><a:solidFill><a:srgbClr val="${pillBorder}"><a:alpha val="75000"/></a:srgbClr></a:solidFill></a:ln>
    </p:spPr>
    <p:txBody>
      <a:bodyPr wrap="none" lIns="91440" tIns="22860" rIns="91440" bIns="22860" anchor="ctr"/>
      <a:lstStyle/>
      <a:p>
        <a:pPr algn="l"><a:buNone/></a:pPr>
        <a:r><a:rPr lang="en-US" sz="900" b="1" dirty="0"><a:solidFill><a:srgbClr val="${pal.accent}"/></a:solidFill><a:latin typeface="Segoe UI"/></a:rPr><a:t>◆ </a:t></a:r>
        <a:r><a:rPr lang="en-US" sz="900" b="1" dirty="0"><a:solidFill><a:srgbClr val="${markColor}"/></a:solidFill><a:latin typeface="Segoe UI"/></a:rPr><a:t>ArixAI</a:t></a:r>
        <a:r><a:rPr lang="en-US" sz="800" dirty="0"><a:solidFill><a:srgbClr val="${markColor}"><a:alpha val="72000"/></a:srgbClr></a:solidFill><a:latin typeface="Segoe UI"/></a:rPr><a:t>  •  Studio</a:t></a:r>
      </a:p>
    </p:txBody>
  </p:sp>`;

  // 2. Whisper-subtle diagonal locked ArixAI master imprint (6% opacity, non-intrusive)
  const imprint = `<p:sp>
    <p:nvSpPr>
      <p:cNvPr id="902" name="ArixAI_Locked_Watermark_Imprint"/>
      <p:cNvSpPr txBox="1"><a:spLocks ${lockAttrs}/></p:cNvSpPr>
      <p:nvPr userDrawn="1"/>
    </p:nvSpPr>
    <p:spPr>
      <a:xfrm rot="-1500000"><a:off x="${Math.round(W * 0.25)}" y="${Math.round(H * 0.36)}"/><a:ext cx="${Math.round(W * 0.50)}" cy="1600000"/></a:xfrm>
      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      <a:noFill/>
      <a:ln><a:noFill/></a:ln>
    </p:spPr>
    <p:txBody>
      <a:bodyPr wrap="none" anchor="ctr"/>
      <a:lstStyle/>
      <a:p>
        <a:pPr algn="ctr"><a:buNone/></a:pPr>
        <a:r><a:rPr lang="en-US" sz="6400" b="1" spc="400" dirty="0"><a:solidFill><a:srgbClr val="${markColor}"><a:alpha val="5500"/></a:srgbClr></a:solidFill><a:latin typeface="Segoe UI"/></a:rPr><a:t>ArixAI</a:t></a:r>
      </a:p>
    </p:txBody>
  </p:sp>`;

  return `${imprint}\n${badge}`;
}

function parseDataUriImage(dataUri) {
  if (!dataUri || typeof dataUri !== 'string') return null;
  const m = dataUri.match(/^data:image\/(jpeg|jpg|png);base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) return null;
  const ext = m[1].toLowerCase() === 'png' ? 'png' : 'jpg';
  try {
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length < 100) return null;
    return { ext, buf };
  } catch {
    return null;
  }
}

function buildSlideXml(slide, index, total, pal, imgRelId = null, secRelIds = []) {
  const W = 12192000;
  const H = 6858000;
  const { isLight, bg, surf, surfAlt, ink, muted, surfInk, surfMuted, accent, accentB, accentC, border, headFace, bodyFace, texture } = pal;
  const shapes = [];
  let sid = 2;

  // Top tri-tone editorial accent bar
  shapes.push(buildRectXml(sid++, 'AccentBarA', 0, 0, Math.round(W * 0.45), 68000, accent));
  shapes.push(buildRectXml(sid++, 'AccentBarB', Math.round(W * 0.45), 0, Math.round(W * 0.35), 68000, accentB));
  shapes.push(buildRectXml(sid++, 'AccentBarC', Math.round(W * 0.80), 0, Math.round(W * 0.20), 68000, accentC));

  if (texture === 'editorial-frame' || texture === 'fine-paper') {
    shapes.push(buildRectXml(sid++, 'FrameTop', 240000, 175000, W - 480000, 10000, border));
  } else if (texture === 'blueprint-grid') {
    shapes.push(buildRectXml(sid++, 'TickTLH', 220000, 185000, 240000, 14000, accent));
    shapes.push(buildRectXml(sid++, 'TickTLV', 220000, 185000, 14000, 240000, accent));
  }

  const titleText = String(slide.title || `Slide ${index + 1}`).slice(0, 140);
  const subtitleText = String(slide.subtitle || '').slice(0, 220);
  const kickerText = String(slide.kicker || '').toUpperCase().slice(0, 48);
  const layout = slide.layout || 'split_image_text';

  if (layout === 'title_slide' || layout === 'section_divider' || layout === 'closing_cta') {
    if (imgRelId) {
      // Clean editorial split hero (ZERO harsh black box on white!)
      shapes.push(buildRectXml(sid++, 'HeroRail', 0, 68000, 115000, H - 68000, accent));
      const leftW = Math.round(W * 0.52);
      const rightX = leftW + 240000;
      const rightW = W - rightX - 480000;
      if (kickerText) {
        shapes.push(buildTextBoxXml(sid++, 'Kicker', 620000, 1520000, leftW - 700000, 380000, [
          { text: kickerText, fontSize: 11.5, bold: true, color: accent, align: 'l' }
        ], null, null, bodyFace, ink));
      }
      shapes.push(buildTextBoxXml(sid++, 'HeroTitle', 620000, 1960000, leftW - 700000, 1950000, [
        { text: titleText, fontSize: 36, bold: true, color: ink, align: 'l', fontFace: headFace }
      ], null, null, headFace, ink));
      shapes.push(buildRectXml(sid++, 'Divider', 620000, 3980000, 1300000, 52000, accent));
      if (subtitleText) {
        shapes.push(buildTextBoxXml(sid++, 'HeroSubtitle', 620000, 4200000, leftW - 700000, 1300000, [
          { text: subtitleText, fontSize: 16.5, color: muted, align: 'l' }
        ], null, null, bodyFace, muted));
      }
      shapes.push(buildRectXml(sid++, 'HeroPicFrame', rightX - 50000, 740000, rightW + 100000, 5200000, surf, border, true));
      shapes.push(buildPicXml(sid++, 'HeroPhoto', imgRelId, rightX, 790000, rightW, 5100000));
    } else {
      shapes.push(buildRectXml(sid++, 'HeroRail', 0, 68000, 125000, H - 68000, accent));
      if (kickerText) {
        shapes.push(buildTextBoxXml(sid++, 'Kicker', 1200000, 1500000, W - 2400000, 420000, [
          { text: kickerText, fontSize: 12, bold: true, color: accent, align: 'ctr' }
        ], null, null, bodyFace, ink));
      }
      shapes.push(buildTextBoxXml(sid++, 'HeroTitle', 914400, 1980000, W - 1828800, 1800000, [
        { text: titleText, fontSize: 40, bold: true, color: ink, align: 'ctr', fontFace: headFace }
      ], null, null, headFace, ink));
      shapes.push(buildRectXml(sid++, 'Divider', Math.round((W - 1400000) / 2), 3840000, 1400000, 55000, accent));
      if (subtitleText) {
        shapes.push(buildTextBoxXml(sid++, 'HeroSubtitle', 1100000, 4080000, W - 2200000, 1150000, [
          { text: subtitleText, fontSize: 18.5, color: muted, align: 'ctr' }
        ], null, null, bodyFace, muted));
      }
    }
  } else if (layout === 'full_image_quote') {
    const qText = String(slide.quote || titleText);
    const qAuthor = String(slide.quoteAuthor || subtitleText || 'Key Insight');
    if (imgRelId) {
      shapes.push(buildRectXml(sid++, 'QuoteImgFrame', 520000, 920000, 4500000, 4950000, surf, border, true));
      shapes.push(buildPicXml(sid++, 'QuotePhoto', imgRelId, 570000, 970000, 4400000, 4850000));
      shapes.push(buildRectXml(sid++, 'QuoteCard', 5300000, 1150000, 6350000, 4450000, surf, border, true));
      shapes.push(buildRectXml(sid++, 'QuoteRail', 5300000, 1150000, 95000, 4450000, accent));
      shapes.push(buildTextBoxXml(sid++, 'QuoteBody', 5580000, 1480000, 5880000, 2900000, [
        { text: `“${qText}”`, fontSize: 23, italic: true, bold: true, color: surfInk, fontFace: 'Georgia' }
      ], null, null, 'Georgia', surfInk));
      shapes.push(buildTextBoxXml(sid++, 'QuoteAuthor', 5580000, 4620000, 5880000, 520000, [
        { text: `— ${qAuthor}`, fontSize: 14, bold: true, color: accent }
      ], null, null, bodyFace, accent));
    } else {
      shapes.push(buildRectXml(sid++, 'QuoteCard', 850000, 1380000, W - 1700000, 4050000, surf, border, true));
      shapes.push(buildRectXml(sid++, 'QuoteRail', 850000, 1380000, 105000, 4050000, accent));
      shapes.push(buildTextBoxXml(sid++, 'QuoteBody', 1200000, 1700000, W - 2400000, 2600000, [
        { text: `“${qText}”`, fontSize: 26, italic: true, bold: true, color: surfInk, fontFace: 'Georgia' }
      ], null, null, 'Georgia', surfInk));
      shapes.push(buildTextBoxXml(sid++, 'QuoteAuthor', 1200000, 4520000, W - 2400000, 520000, [
        { text: `— ${qAuthor}`, fontSize: 14.5, bold: true, color: accent }
      ], null, null, bodyFace, accent));
    }
  } else {
    if (kickerText) {
      shapes.push(buildTextBoxXml(sid++, 'Kicker', 550000, 230000, W - 1100000, 290000, [
        { text: kickerText, fontSize: 10.5, bold: true, color: accent, align: 'l' }
      ], null, null, bodyFace, accent));
    }
    shapes.push(buildTextBoxXml(sid++, 'Title', 550000, 510000, W - 1100000, 720000, [
      { text: titleText, fontSize: 26, bold: true, color: ink, align: 'l', fontFace: headFace }
    ], null, null, headFace, ink));
    if (subtitleText) {
      shapes.push(buildTextBoxXml(sid++, 'Subtitle', 550000, 1210000, W - 1100000, 400000, [
        { text: subtitleText, fontSize: 13.5, color: muted, align: 'l' }
      ], null, null, bodyFace, muted));
    }

    if (layout === 'comparison_matrix' && slide.table && Array.isArray(slide.table.headers) && Array.isArray(slide.table.rows)) {
      shapes.push(buildNativeTableXml(sid++, 550000, 1740000, W - 1100000, 4420000, slide.table.headers, slide.table.rows, pal));
    } else if (layout === 'kpi_spotlight' && Array.isArray(slide.metrics) && slide.metrics.length) {
      const cnt = Math.min(slide.metrics.length, 4);
      const gap = 220000;
      const cw = Math.round((W - 1100000 - gap * (cnt - 1)) / cnt);
      slide.metrics.slice(0, cnt).forEach((m, idx) => {
        const cx = 550000 + idx * (cw + gap);
        const aCol = [accent, accentB, accentC, accent][idx % 4];
        shapes.push(buildRectXml(sid++, `KpiCard${idx}`, cx, 1800000, cw, 4150000, surf, border, true));
        shapes.push(buildRectXml(sid++, `KpiTop${idx}`, cx, 1800000, cw, 78000, aCol));
        shapes.push(buildTextBoxXml(sid++, `KpiTxt${idx}`, cx + 120000, 1980000, cw - 240000, 3800000, [
          { text: String(m.label || 'METRIC').toUpperCase(), fontSize: 10.5, bold: true, color: surfMuted, spaceAfter: 8 },
          { text: String(m.value || '—'), fontSize: 30, bold: true, color: ensureReadableHex(aCol, surf, 3.8), fontFace: headFace, spaceAfter: 8 },
          ...(m.delta ? [{ text: String(m.delta), fontSize: 11.5, bold: true, color: ensureReadableHex(accentC, surf, 3.8), spaceAfter: 6 }] : []),
          ...(m.note ? [{ text: String(m.note), fontSize: 12, color: surfMuted }] : [])
        ], null, null, bodyFace, surfInk));
      });
    } else if (layout === 'photo_collage_trio') {
      const captions = Array.isArray(slide.photoCaptions) ? slide.photoCaptions : (slide.bullets || []);
      const gap = 220000;
      const cw = Math.round((W - 1100000 - gap * 2) / 3);
      [0, 1, 2].forEach(idx => {
        const cx = 550000 + idx * (cw + gap);
        const colA = [accent, accentB, accentC][idx % 3];
        const rel = secRelIds[idx] || (idx === 0 ? imgRelId : null);
        shapes.push(buildRectXml(sid++, `TrioCard${idx}`, cx, 1760000, cw, 4380000, surf, border, true));
        if (rel) {
          shapes.push(buildPicXml(sid++, `TrioPic${idx}`, rel, cx + 40000, 1800000, cw - 80000, 2750000));
        } else {
          shapes.push(buildRectXml(sid++, `TrioSlot${idx}`, cx + 40000, 1800000, cw - 80000, 2750000, surfAlt, null, false));
        }
        shapes.push(buildRectXml(sid++, `TrioRule${idx}`, cx, 4580000, cw, 55000, colA));
        shapes.push(buildTextBoxXml(sid++, `TrioCap${idx}`, cx + 110000, 4720000, cw - 220000, 1300000, [
          { text: String(captions[idx] || `Visual Highlight ${idx + 1}`), fontSize: 12, bold: true, color: surfInk }
        ], null, null, bodyFace, surfInk));
      });
    } else if (layout === 'bento_grid' && Array.isArray(slide.columns) && slide.columns.length) {
      const cols = slide.columns.slice(0, 4);
      const gap = 200000;
      const cw = Math.round((W - 1100000 - gap * (cols.length - 1)) / cols.length);
      cols.forEach((c, idx) => {
        const cx = 550000 + idx * (cw + gap);
        const colA = [accent, accentB, accentC, accent][idx % 4];
        shapes.push(buildRectXml(sid++, `BentoCard${idx}`, cx, 1780000, cw, 4320000, surf, border, true));
        shapes.push(buildRectXml(sid++, `BentoTop${idx}`, cx, 1780000, cw, 75000, colA));
        const paras = [];
        if (c.tag) paras.push({ text: String(c.tag).toUpperCase(), fontSize: 10, bold: true, color: ensureReadableHex(colA, surf, 3.8), spaceAfter: 6 });
        paras.push({ text: String(c.heading || c.title || ''), fontSize: 15, bold: true, color: surfInk, fontFace: headFace, spaceAfter: 8 });
        if (c.body) paras.push({ text: String(c.body), fontSize: 12, color: surfMuted, spaceAfter: 6 });
        if (Array.isArray(c.points)) {
          for (const pt of c.points.slice(0, 3)) paras.push({ text: String(pt), fontSize: 11.5, color: surfInk, bullet: true });
        }
        shapes.push(buildTextBoxXml(sid++, `BentoTxt${idx}`, cx + 120000, 1950000, cw - 240000, 4000000, paras, null, null, bodyFace, surfInk));
      });
    } else if ((layout === 'timeline_roadmap' || layout === 'process_chevron_flow') && Array.isArray(slide.timeline) && slide.timeline.length) {
      const steps = slide.timeline.slice(0, 5);
      const gap = 160000;
      const cw = Math.round((W - 1100000 - gap * (steps.length - 1)) / steps.length);
      steps.forEach((t, idx) => {
        const cx = 550000 + idx * (cw + gap);
        const colA = [accent, accentB, accentC, accent, accentB][idx % 5];
        const hdrFg = ensureReadableHex('FFFFFF', colA, 4.5);
        shapes.push(buildTextBoxXml(sid++, `StepHdr${idx}`, cx, 1820000, cw, 560000, [
          { text: String(t.step || `0${idx + 1}`).toUpperCase(), fontSize: 11, bold: true, color: hdrFg, align: 'ctr' }
        ], colA, null, bodyFace, hdrFg));
        shapes.push(buildRectXml(sid++, `StepCard${idx}`, cx, 2520000, cw, 3550000, surf, border, true));
        shapes.push(buildRectXml(sid++, `StepTop${idx}`, cx, 2520000, cw, 65000, colA));
        shapes.push(buildTextBoxXml(sid++, `StepTxt${idx}`, cx + 110000, 2680000, cw - 220000, 3250000, [
          { text: String(t.title || ''), fontSize: 13.5, bold: true, color: surfInk, fontFace: headFace, spaceAfter: 8 },
          { text: String(t.detail || ''), fontSize: 11.5, color: surfMuted }
        ], null, null, bodyFace, surfInk));
      });
    } else if (layout === 'swot_quadrant' && Array.isArray(slide.quadrants) && slide.quadrants.length) {
      const qColors = [accentC, 'DC2626', accent, accentB];
      const qw = Math.round((W - 1100000 - 240000) / 2);
      const qh = 2050000;
      slide.quadrants.slice(0, 4).forEach((q, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const qx = 550000 + col * (qw + 240000);
        const qy = 1780000 + row * (qh + 200000);
        const qc = qColors[idx % 4];
        shapes.push(buildRectXml(sid++, `Quad${idx}`, qx, qy, qw, qh, surf, border, true));
        shapes.push(buildRectXml(sid++, `QuadRail${idx}`, qx, qy, 85000, qh, qc));
        shapes.push(buildTextBoxXml(sid++, `QuadTxt${idx}`, qx + 170000, qy + 100000, qw - 260000, qh - 180000, [
          { text: `${q.tag || ''} — ${q.heading || ''}`, fontSize: 14, bold: true, color: ensureReadableHex(qc, surf, 3.8), spaceAfter: 6 },
          ...(q.points || []).slice(0, 4).map(pt => ({ text: pt, fontSize: 12, color: surfInk, bullet: true }))
        ], null, null, bodyFace, surfInk));
      });
    } else if (layout === 'pros_cons_duel' && slide.prosCons) {
      const cw = Math.round((W - 1100000 - 280000) / 2);
      const panels = [
        { x: 550000, title: slide.prosCons.leftTitle || 'Advantages', items: slide.prosCons.leftItems || [], col: accentC },
        { x: 550000 + cw + 280000, title: slide.prosCons.rightTitle || 'Trade-Offs & Risks', items: slide.prosCons.rightItems || [], col: 'DC2626' }
      ];
      panels.forEach((p, idx) => {
        shapes.push(buildRectXml(sid++, `Duel${idx}`, p.x, 1800000, cw, 4350000, surf, border, true));
        shapes.push(buildRectXml(sid++, `DuelTop${idx}`, p.x, 1800000, cw, 80000, p.col));
        shapes.push(buildTextBoxXml(sid++, `DuelTxt${idx}`, p.x + 160000, 1980000, cw - 320000, 4000000, [
          { text: p.title, fontSize: 16.5, bold: true, color: ensureReadableHex(p.col, surf, 3.8), fontFace: headFace, spaceAfter: 10 },
          ...p.items.slice(0, 5).map(it => ({ text: it, fontSize: 13, color: surfInk, bullet: true, spaceAfter: 6 }))
        ], null, null, bodyFace, surfInk));
      });
    } else if (layout === 'flywheel_hub' && slide.flywheel && Array.isArray(slide.flywheel.nodes) && slide.flywheel.nodes.length) {
      const nodes = slide.flywheel.nodes.slice(0, 6);
      const coreFg = ensureReadableHex('FFFFFF', accent, 4.5);
      shapes.push(buildTextBoxXml(sid++, 'FlywheelCore', 4950000, 2900000, 2290000, 1500000, [
        { text: String(slide.flywheel.core || titleText), fontSize: 13.5, bold: true, color: coreFg, align: 'ctr', fontFace: headFace }
      ], accent, accentB, headFace, coreFg));
      nodes.forEach((nd, idx) => {
        const ang = (-Math.PI / 2) + (idx * 2 * Math.PI / nodes.length);
        const nx = Math.max(450000, Math.min(8900000, Math.round(6096000 + 3850000 * Math.cos(ang) - 1350000)));
        const ny = Math.max(1750000, Math.min(5400000, Math.round(3750000 + 1850000 * Math.sin(ang) - 480000)));
        shapes.push(buildTextBoxXml(sid++, `FlyNode${idx}`, nx, ny, 2700000, 980000, [
          { text: String(nd.label || ''), fontSize: 11.5, bold: true, color: surfInk, fontFace: headFace },
          { text: String(nd.detail || ''), fontSize: 9.5, color: surfMuted, fontFace: bodyFace }
        ], surf, idx % 2 === 0 ? accent : accentB, bodyFace, surfInk));
      });
    } else if (layout === 'plotted_quadrant' && slide.plottedQuadrant && Array.isArray(slide.plottedQuadrant.points)) {
      const bx = 750000, by = 1780000, bw = W - 1500000, bh = 4400000;
      shapes.push(buildRectXml(sid++, 'PlotArea', bx, by, bw, bh, surf, border, true));
      shapes.push(buildRectXml(sid++, 'AxisV', bx + Math.round(bw / 2), by, 16000, bh, border));
      shapes.push(buildRectXml(sid++, 'AxisH', bx, by + Math.round(bh / 2), bw, 16000, border));
      slide.plottedQuadrant.points.slice(0, 10).forEach((pt, idx) => {
        const px = bx + Math.round((Math.max(8, Math.min(92, Number(pt.x) || 50)) / 100) * bw);
        const py = by + bh - Math.round((Math.max(8, Math.min(92, Number(pt.y) || 50)) / 100) * bh);
        shapes.push(buildRectXml(sid++, `Dot${idx}`, px - 95000, py - 95000, 190000, 190000, pt.highlight ? accent : accentB, surf, true));
        shapes.push(buildTextBoxXml(sid++, `DotLbl${idx}`, Math.max(bx, px - 800000), py + 115000, 1600000, 280000, [
          { text: String(pt.label || ''), fontSize: 9.5, bold: Boolean(pt.highlight), color: surfInk, align: 'ctr', fontFace: bodyFace }
        ], null, null, bodyFace, surfInk));
      });
    } else if (layout === 'waterfall_bridge' && slide.waterfall && Array.isArray(slide.waterfall.steps) && slide.waterfall.steps.length) {
      const steps = slide.waterfall.steps.slice(0, 7);
      const unit = slide.waterfall.unit || '';
      let run = 0;
      const bars = steps.map((st, idx) => {
        const v = Number(st.value) || 0;
        const isT = Boolean(st.isTotal || idx === 0 || idx === steps.length - 1);
        const s0 = isT ? 0 : run;
        const e0 = isT ? v : run + v;
        run = e0;
        return { label: st.label, v, isT, lo: Math.min(s0, e0), hi: Math.max(s0, e0) };
      });
      const maxV = Math.max(1, ...bars.map(b => b.hi));
      const minV = Math.min(0, ...bars.map(b => b.lo));
      const sp = Math.max(1, maxV - minV);
      const areaX = 750000, areaY = 1900000, areaW = W - 1500000, areaH = 3850000;
      const colW = Math.round(areaW / bars.length);
      bars.forEach((br, idx) => {
        const bH = Math.max(180000, Math.round(((br.hi - br.lo) / sp) * (areaH - 450000)));
        const bY = areaY + (areaH - 450000) - Math.round(((br.hi - minV) / sp) * (areaH - 450000));
        const col = br.isT ? accent : (br.v >= 0 ? '059669' : 'DC2626');
        const bx = areaX + idx * colW + Math.round(colW * 0.18);
        const bw = Math.round(colW * 0.64);
        shapes.push(buildRectXml(sid++, `WfBar${idx}`, bx, bY, bw, bH, col, null, true));
        shapes.push(buildTextBoxXml(sid++, `WfVal${idx}`, bx - 100000, Math.max(1700000, bY - 260000), bw + 200000, 260000, [
          { text: `${!br.isT && br.v > 0 ? '+' : ''}${br.v}${unit}`, fontSize: 10, bold: true, color: ink, align: 'ctr', fontFace: bodyFace }
        ], null, null, bodyFace, ink));
        shapes.push(buildTextBoxXml(sid++, `WfLbl${idx}`, areaX + idx * colW, areaY + areaH - 360000, colW, 340000, [
          { text: String(br.label || ''), fontSize: 9.5, color: muted, align: 'ctr', fontFace: bodyFace }
        ], null, null, bodyFace, muted));
      });
    } else {
      // General rich structured card body (+ optional embedded image on right or left)
      const imgLeft = layout === 'split_text_image' && Boolean(imgRelId);
      const bodyW = imgRelId ? Math.round((W - 1100000) * 0.56) : (W - 1100000);
      const bodyX = imgLeft ? (W - 550000 - bodyW) : 550000;
      if (imgRelId) {
        const imgW = (W - 1100000) - bodyW - 240000;
        const imgX = imgLeft ? 550000 : (550000 + bodyW + 240000);
        shapes.push(buildRectXml(sid++, 'SlidePhotoFrame', imgX - 40000, 1740000, imgW + 80000, 4430000, surf, border, true));
        shapes.push(buildPicXml(sid++, 'SlidePhoto', imgRelId, imgX, 1780000, imgW, 4350000));
      }
      const bodyParas = [];
      if (slide.heroStat) {
        bodyParas.push({ text: `${slide.heroStat.value}  (${slide.heroStat.label})`, fontSize: 26, bold: true, color: ensureReadableHex(accent, surf, 3.8), fontFace: headFace, spaceAfter: 8 });
        if (slide.heroStat.context) bodyParas.push({ text: slide.heroStat.context, fontSize: 13.5, color: surfMuted, spaceAfter: 10 });
      }
      if (slide.caseStudy) {
        bodyParas.push({ text: `Challenge: ${slide.caseStudy.challenge}`, fontSize: 13.5, color: surfInk, bullet: true, spaceAfter: 6 });
        bodyParas.push({ text: `Strategy: ${slide.caseStudy.strategy}`, fontSize: 13.5, color: surfInk, bullet: true, spaceAfter: 6 });
        bodyParas.push({ text: `Result (${slide.caseStudy.impactMetric || 'Impact'}): ${slide.caseStudy.result}`, fontSize: 13.5, bold: true, color: ensureReadableHex(accentC, surf, 3.8), bullet: true, spaceAfter: 6 });
      }
      if (Array.isArray(slide.funnel) && slide.funnel.length) {
        for (const f of slide.funnel.slice(0, 5)) {
          bodyParas.push({ text: `${f.stage}${f.metric ? ' [' + f.metric + ']' : ''}: ${f.detail}`, fontSize: 14, color: surfInk, bullet: true, spaceAfter: 6 });
        }
      }
      if (Array.isArray(slide.layers) && slide.layers.length) {
        for (const l of slide.layers.slice(0, 5)) {
          bodyParas.push({ text: `${l.tier} — ${l.title}: ${(l.components || []).join(', ')} — ${l.detail}`, fontSize: 13.5, color: surfInk, bullet: true, spaceAfter: 6 });
        }
      }
      if (Array.isArray(slide.bullets) && slide.bullets.length) {
        for (const b of slide.bullets.slice(0, 6)) {
          bodyParas.push({ text: String(b).slice(0, 240), fontSize: 14.5, color: surfInk, bullet: true, spaceAfter: 8 });
        }
      }
      if (Array.isArray(slide.timeline) && slide.timeline.length) {
        for (const t of slide.timeline.slice(0, 5)) {
          bodyParas.push({ text: `${t.step || ''} — ${t.title || ''}: ${t.detail || ''}`, fontSize: 13.5, color: surfInk, bullet: true, spaceAfter: 6 });
        }
      }
      if (Array.isArray(slide.columns) && slide.columns.length) {
        for (const c of slide.columns.slice(0, 4)) {
          bodyParas.push({ text: `${c.heading || c.title || ''}: ${c.body || (Array.isArray(c.points) ? c.points.join('; ') : '')}`, fontSize: 13.5, color: surfInk, bullet: true, spaceAfter: 6 });
        }
      }
      if (slide.quote) {
        bodyParas.push({ text: `“${slide.quote}”`, fontSize: 20, italic: true, color: surfInk, align: 'ctr', spaceAfter: 8 });
      }
      if (slide.callout) {
        bodyParas.push({ text: `Key Takeaway: ${slide.callout}`, fontSize: 13, bold: true, color: ensureReadableHex(accent, surf, 3.8) });
      }
      if (bodyParas.length) {
        shapes.push(buildTextBoxXml(sid++, 'BodyCard', bodyX, 1780000, bodyW, 4350000, bodyParas, surf, border, bodyFace, surfInk));
      }
    }
  }

  // Right-aligned page number + attribution (left corner reserved for locked Slide Master ArixAI watermark)
  shapes.push(buildTextBoxXml(sid++, 'Footer', 2600000, H - 395000, W - 3150000, 260000, [
    { text: `${slide.imageAttribution ? 'Photo: ' + slide.imageAttribution + '  •  ' : ''}${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, fontSize: 9.5, color: muted, align: 'r' }
  ], null, null, bodyFace, muted));

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" showMasterSp="1">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapes.join('\n')}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

function buildNotesSlideXml(notesText) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes Placeholder"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr/>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1200"/><a:t>${xmlEsc(notesText || '')}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`;
}

export function buildFailsafePptxBuffer(payload) {
  const slides = Array.isArray(payload?.slides) && payload.slides.length
    ? payload.slides.slice(0, 80)
    : [{ slideNumber: 1, layout: 'title_slide', title: payload?.metadata?.title || 'Presentation', subtitle: 'Generated by ArixAI' }];

  const pal = normalizeExportPalette(payload?.metadata?.palette);
  const entries = [];
  const extraOverrides = [];
  let hasJpg = false;
  let hasPng = false;

  slides.forEach((s, idx) => {
    const slideNum = idx + 1;
    const rels = [
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'
    ];
    let nextRid = 2;
    let imgRelId = null;
    const secRelIds = [];

    const parsedImg = parseDataUriImage(s.imageDataUri);
    if (parsedImg) {
      if (parsedImg.ext === 'png') hasPng = true; else hasJpg = true;
      const mediaName = `ppt/media/image${slideNum}.${parsedImg.ext}`;
      entries.push({ name: mediaName, data: parsedImg.buf });
      imgRelId = `rId${nextRid++}`;
      rels.push(`<Relationship Id="${imgRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${slideNum}.${parsedImg.ext}"/>`);
    }

    if (Array.isArray(s.secondaryImageDataUris) && s.secondaryImageDataUris.length) {
      s.secondaryImageDataUris.slice(0, 3).forEach((uri, sIdx) => {
        const parsedSec = parseDataUriImage(uri);
        if (parsedSec) {
          if (parsedSec.ext === 'png') hasPng = true; else hasJpg = true;
          const mediaName = `ppt/media/image${slideNum}_s${sIdx + 1}.${parsedSec.ext}`;
          entries.push({ name: mediaName, data: parsedSec.buf });
          const rId = `rId${nextRid++}`;
          secRelIds.push(rId);
          rels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${slideNum}_s${sIdx + 1}.${parsedSec.ext}"/>`);
        } else {
          secRelIds.push(null);
        }
      });
    }

    if (s.speakerNotes && String(s.speakerNotes).trim()) {
      const notesRid = `rId${nextRid++}`;
      rels.push(`<Relationship Id="${notesRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${slideNum}.xml"/>`);
      extraOverrides.push(`<Override PartName="/ppt/notesSlides/notesSlide${slideNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`);
      entries.push({ name: `ppt/notesSlides/notesSlide${slideNum}.xml`, data: buildNotesSlideXml(s.speakerNotes) });
      entries.push({
        name: `ppt/notesSlides/_rels/notesSlide${slideNum}.xml.rels`,
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${slideNum}.xml"/>
</Relationships>`
      });
    }

    entries.push({ name: `ppt/slides/slide${slideNum}.xml`, data: buildSlideXml(s, idx, slides.length, pal, imgRelId, secRelIds) });
    entries.push({
      name: `ppt/slides/_rels/slide${slideNum}.xml.rels`,
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${rels.join('\n  ')}
</Relationships>`
    });
  });

  const slideOverrides = slides.map((_, i) =>
    `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
  ).join('\n  ');

  entries.unshift({
    name: '[Content_Types].xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasJpg ? '<Default Extension="jpg" ContentType="image/jpeg"/>' : ''}
  ${hasPng ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${slideOverrides}
  ${extraOverrides.join('\n  ')}
</Types>`
  });

  entries.push({
    name: '_rels/.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  });

  const sldIdLst = slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('');
  entries.push({
    name: 'ppt/presentation.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdLst}</p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000" type="screen16x9"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  });

  const presRels = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
    ...slides.map((_, i) => `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`)
  ].join('\n  ');

  entries.push({
    name: 'ppt/_rels/presentation.xml.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${presRels}
</Relationships>`
  });

  // Slide Master embeds the NON-REMOVABLE locked ArixAI watermark on every slide
  const masterWatermarks = buildMasterWatermarkShapesXml(pal);
  entries.push({
    name: 'ppt/slideMasters/slideMaster1.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${pal.bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${masterWatermarks}
    </p:spTree>
  </p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  });

  entries.push({
    name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`
  });

  entries.push({
    name: 'ppt/slideLayouts/slideLayout1.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" showMasterSp="1">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`
  });

  entries.push({
    name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`
  });

  entries.push({
    name: 'ppt/theme/theme1.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="ArixCustomTheme">
  <a:themeElements>
    <a:clrScheme name="ArixBespoke">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E293B"/></a:dk2><a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="${pal.accent}"/></a:accent1><a:accent2><a:srgbClr val="${pal.accentB}"/></a:accent2>
      <a:accent3><a:srgbClr val="${pal.accentC}"/></a:accent3><a:accent4><a:srgbClr val="D97706"/></a:accent4>
      <a:accent5><a:srgbClr val="E11D48"/></a:accent5><a:accent6><a:srgbClr val="0284C7"/></a:accent6>
      <a:hlink><a:srgbClr val="${pal.accent}"/></a:hlink><a:folHlink><a:srgbClr val="${pal.accentB}"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="ArixFonts">
      <a:majorFont><a:latin typeface="${xmlEsc(pal.headFace)}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="${xmlEsc(pal.bodyFace)}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="ArixFmt">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`
  });

  return createZipBuffer(entries);
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!payload || !Array.isArray(payload.slides) || payload.slides.length === 0) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Invalid presentation payload: slides[] required' }));
      return;
    }

    const pptxBuf = buildFailsafePptxBuffer(payload);
    const safeName = String(payload.metadata?.title || 'ArixAI_Presentation')
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 64) || 'ArixAI_Presentation';

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pptx"`);
    res.setHeader('X-Arix-Export-Path', 'server-failsafe-ooxml-v10-16x9-watermarked');
    res.end(pptxBuf);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err?.message || 'Server PPTX export failed' }));
  }
}
