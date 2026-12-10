// ============================================================================
// ARIX LIVE SLIDE STUDIO — V8.5 (Publication-Grade 16:9 UI + Failsafe Export)
// - True 16:9 Widescreen Lock (LAYOUT_WIDE = 13.333" x 7.5") — ZERO clipping
// - Native Math & Scientific Typography Renderer (Unicode superscripts,
//   subscripts, Greek symbols, LaTeX-to-Unicode for PPTX + KaTeX in Web UI)
// - WCAG Contrast Guard (ensureReadableColor + deep editorial scrims) — ZERO
//   text camouflage on dark or light themes or bright photos
// - Magazine-Grade Visual Kick: sleek 0.08 radius cards, accent-rail bullets,
//   horizontal timeline tracks, framed charts with data labels, premium fonts
// - Live Image Search ONLY (/api/image-search) — ZERO AI image generation
// - Dual-Path Failsafe Export (PptxGenJS + Server OOXML /api/pptx-export)
// ============================================================================

const STUDIO_THEMES = [
  { id: 'obsidian-aurora', name: 'Obsidian Aurora', mode: 'dark', bg: '#080D1A', surface: '#111A2E', surfaceAlt: '#17233D', ink: '#F8FAFC', muted: '#CBD5E1', a: '#38BDF8', b: '#A78BFA', c: '#34D399', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', webHeading: "'Plus Jakarta Sans','Inter',system-ui,sans-serif", webBody: "'Inter',system-ui,sans-serif" },
  { id: 'swiss-paper', name: 'Swiss Editorial', mode: 'light', bg: '#F7F6F2', surface: '#FFFFFF', surfaceAlt: '#EEF0F4', ink: '#0F172A', muted: '#334155', a: '#1D4ED8', b: '#0F766E', c: '#B45309', headingFont: 'Georgia', bodyFont: 'Segoe UI', webHeading: "'Georgia','Times New Roman',serif", webBody: "'Inter',system-ui,sans-serif" },
  { id: 'deep-cobalt', name: 'Deep Cobalt', mode: 'dark', bg: '#061121', surface: '#0E1F3A', surfaceAlt: '#152B4D', ink: '#F8FAFC', muted: '#CBD5E1', a: '#60A5FA', b: '#2DD4BF', c: '#C084FC', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', webHeading: "'Plus Jakarta Sans','Inter',system-ui,sans-serif", webBody: "'Inter',system-ui,sans-serif" },
  { id: 'executive-gold', name: 'Executive Gold', mode: 'dark', bg: '#0F0C08', surface: '#1C1610', surfaceAlt: '#261E16', ink: '#FFFDF7', muted: '#DDD2BE', a: '#F59E0B', b: '#FBBF24', c: '#FB923C', headingFont: 'Georgia', bodyFont: 'Segoe UI', webHeading: "'Georgia','Times New Roman',serif", webBody: "'Inter',system-ui,sans-serif" },
  { id: 'forest-ink', name: 'Forest Ink', mode: 'dark', bg: '#06130E', surface: '#0D221A', surfaceAlt: '#133025', ink: '#F0FDF4', muted: '#C7E2D6', a: '#34D399', b: '#22D3EE', c: '#A3E635', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', webHeading: "'Plus Jakarta Sans','Inter',system-ui,sans-serif", webBody: "'Inter',system-ui,sans-serif" },
  { id: 'editorial-warm', name: 'Editorial Warm', mode: 'light', bg: '#FCF9F2', surface: '#FFFFFF', surfaceAlt: '#F3ECE1', ink: '#1C1917', muted: '#44403C', a: '#C2410C', b: '#0F766E', c: '#B45309', headingFont: 'Georgia', bodyFont: 'Segoe UI', webHeading: "'Georgia','Times New Roman',serif", webBody: "'Inter',system-ui,sans-serif" }
];

const LAYOUT_LABELS = {
  title_slide: 'Hero Cover',
  section_divider: 'Section Divider',
  split_image_text: 'Split (Photo Right)',
  split_text_image: 'Split (Photo Left)',
  full_image_quote: 'Quote Spotlight',
  kpi_spotlight: 'KPI Metrics',
  comparison_matrix: 'Comparison Table',
  timeline_roadmap: 'Timeline Roadmap',
  data_chart: 'Data Chart',
  bento_grid: 'Bento Grid',
  bullet_points: 'Executive Brief',
  closing_cta: 'Closing Bookend'
};

// ============================================================================
// MATH & SCIENTIFIC TYPOGRAPHY FORMATTER (PPTX + WEB SAFE)
// ============================================================================
const SUP_MAP = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', 'n': 'ⁿ', 'i': 'ⁱ', 'x': 'ˣ', 'y': 'ʸ', 'k': 'ᵏ', 'm': 'ᵐ', 't': 'ᵗ'
};
const SUB_MAP = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', 'a': 'ₐ', 'e': 'ₑ', 'i': 'ᵢ', 'n': 'ₙ', 'o': 'ₒ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'x': 'ₓ'
};

function toSuperscript(str) {
  return String(str).split('').map(ch => SUP_MAP[ch] || ch).join('');
}
function toSubscript(str) {
  return String(str).split('').map(ch => SUB_MAP[ch] || ch).join('');
}

export function formatMathForDisplay(raw) {
  if (raw == null) return '';
  let s = String(raw);
  // Strip LaTeX math wrappers ($...$, $$...$$, \(...\), \[...\])
  s = s.replace(/\$\$([\s\S]*?)\$\$/g, '$1')
       .replace(/\\\(([\s\S]*?)\\\)/g, '$1')
       .replace(/\\\[([\s\S]*?)\\\]/g, '$1')
       .replace(/\$([^$\n]{1,120})\$/g, '$1');

  // Common LaTeX commands -> crisp Unicode math symbols
  const latexReplacements = [
    [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1 / $2)'],
    [/\\sqrt\{([^{}]+)\}/g, '√($1)'],
    [/\\text\{([^{}]+)\}/g, '$1'],
    [/\\mathrm\{([^{}]+)\}/g, '$1'],
    [/\\mathbf\{([^{}]+)\}/g, '$1'],
    [/\\times\b/g, '×'],
    [/\\cdot\b/g, '·'],
    [/\\pm\b/g, '±'],
    [/\\approx\b/g, '≈'],
    [/\\neq\b/g, '≠'],
    [/\\leq\b/g, '≤'],
    [/\\geq\b/g, '≥'],
    [/\\infty\b/g, '∞'],
    [/\\rightarrow\b|\\to\b/g, '→'],
    [/\\leftarrow\b/g, '←'],
    [/\\Rightarrow\b/g, '⇒'],
    [/\\odot\b/g, '☉'],
    [/\\degree\b|\\circ\b/g, '°'],
    [/\\alpha\b/g, 'α'], [/\\beta\b/g, 'β'], [/\\gamma\b/g, 'γ'], [/\\delta\b/g, 'δ'],
    [/\\Delta\b/g, 'Δ'], [/\\epsilon\b/g, 'ε'], [/\\theta\b/g, 'θ'], [/\\lambda\b/g, 'λ'],
    [/\\mu\b/g, 'μ'], [/\\pi\b/g, 'π'], [/\\rho\b/g, 'ρ'], [/\\sigma\b/g, 'σ'],
    [/\\Sigma\b/g, 'Σ'], [/\\tau\b/g, 'τ'], [/\\phi\b/g, 'φ'], [/\\omega\b/g, 'ω'], [/\\Omega\b/g, 'Ω']
  ];
  for (const [re, rep] of latexReplacements) s = s.replace(re, rep);

  // Scientific notation: 2.0x10^30 or 3.8 x 10^26 -> 2.0 × 10³⁰
  s = s.replace(/(\d(?:\.\d+)?)\s*[xX*]\s*10\^\{?([+-]?\d+)\}?/g, (_, coef, exp) => `${coef} × 10${toSuperscript(exp)}`);
  // Braced & simple superscripts: x^{2}, 10^30, m/s^2
  s = s.replace(/\^\{([^{}]{1,12})\}/g, (_, exp) => toSuperscript(exp));
  s = s.replace(/\^([+-]?\d+|[nxykmti])\b/g, (_, exp) => toSuperscript(exp));
  // Braced & chemical/math subscripts: H_2O, CO_2, M_{sun} -> M☉
  s = s.replace(/M_\{?(?:sun|odot|☉)\}?/gi, 'M☉');
  s = s.replace(/_\{([^{}]{1,10})\}/g, (_, sub) => toSubscript(sub));
  s = s.replace(/([A-Za-z])_(\d{1,3})/g, (_, base, sub) => `${base}${toSubscript(sub)}`);

  // Clean ASCII arrows/operators inside formulas
  s = s.replace(/\s->\s/g, ' → ').replace(/\s<=\s/g, ' ≤ ').replace(/\s>=\s/g, ' ≥ ').replace(/\s\+-\s/g, ' ± ');
  return s;
}

// ============================================================================
// WCAG LUMINANCE & CONTRAST GUARD (ZERO TEXT CAMOUFLAGE)
// ============================================================================
function hexToRgb(hex) {
  const h = hexNoHash(hex, '080D1A');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function relLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(hex1, hex2) {
  const l1 = relLuminance(hex1);
  const l2 = relLuminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
export function ensureReadableColor(fgHex, bgHex, minRatio = 5.0) {
  const fg = hexNoHash(fgHex, 'F8FAFC');
  const bg = hexNoHash(bgHex, '080D1A');
  if (contrastRatio(fg, bg) >= minRatio) return fg;
  return relLuminance(bg) > 0.42 ? '0F172A' : 'F8FAFC';
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function escMath(s) {
  return esc(formatMathForDisplay(s));
}

function hexNoHash(c, fb = '080D1A') {
  const s = String(c || '').replace(/^#/, '').trim();
  return /^[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fb;
}

function getPalette(payload) {
  const found = STUDIO_THEMES.find(t => t.id === payload?.metadata?.themeId);
  if (found) return { ...found, ...(payload?.metadata?.palette || {}), muted: found.muted, headingFont: found.headingFont, bodyFont: found.bodyFont, webHeading: found.webHeading, webBody: found.webBody, surfaceAlt: found.surfaceAlt };
  if (payload?.metadata?.palette && payload.metadata.palette.bg) {
    return { ...STUDIO_THEMES[0], ...payload.metadata.palette };
  }
  return STUDIO_THEMES[0];
}

function notify(msg) {
  if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
    window.showToast(msg);
  }
}

function injectStudioStyles() {
  if (typeof document === 'undefined' || document.getElementById('arix-ppt-studio-css')) return;
  const st = document.createElement('style');
  st.id = 'arix-ppt-studio-css';
  st.textContent = `
    .axppt-root { display:flex; flex-direction:column; height:100%; background:#090d16; color:#f8fafc; font-family:'Inter',system-ui,-apple-system,sans-serif; }
    .axppt-topbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:12px 16px; background:#070b14; border-bottom:1px solid rgba(148,163,184,0.18); position:sticky; top:0; z-index:30; }
    .axppt-btn { display:inline-flex; align-items:center; gap:6px; padding:7px 12px; border-radius:10px; font-size:12px; font-weight:600; border:1px solid rgba(148,163,184,0.25); background:#162033; color:#f8fafc; cursor:pointer; transition:all .15s; }
    .axppt-btn:hover { background:#24334f; }
    .axppt-btn-primary { background:linear-gradient(135deg,#f59e0b,#fbbf24); color:#090d16; border-color:#fbbf24; font-weight:800; }
    .axppt-btn-primary:hover { filter:brightness(1.06); }
    .axppt-body { display:flex; flex:1; min-height:0; overflow:hidden; }
    .axppt-rail { width:215px; flex-shrink:0; overflow-y:auto; padding:12px 10px; background:#070b14; border-right:1px solid rgba(148,163,184,0.15); display:flex; flex-direction:column; gap:10px; }
    .axppt-thumb { border-radius:10px; padding:7px; border:2px solid transparent; background:#111a2e; cursor:pointer; transition:all .15s; position:relative; }
    .axppt-thumb.active { border-color:#38bdf8; box-shadow:0 0 0 2px rgba(56,189,248,0.25); }
    .axppt-thumb-mini { aspect-ratio:16/9; border-radius:6px; overflow:hidden; padding:8px; display:flex; flex-direction:column; justify-content:space-between; font-size:9px; line-height:1.22; position:relative; }
    .axppt-main { flex:1; overflow-y:auto; padding:20px 24px 32px; display:flex; flex-direction:column; align-items:center; gap:14px; background:#0d1322; }
    .axppt-stage-wrap { width:100%; max-width:980px; }
    .axppt-stage { width:100%; aspect-ratio:16/9; border-radius:16px; overflow:hidden; position:relative; box-shadow:0 28px 70px rgba(0,0,0,0.55); border:1px solid rgba(255,255,255,0.12); display:flex; flex-direction:column; }
    .axppt-stage [contenteditable="true"]:focus { outline:2px dashed #38bdf8; outline-offset:3px; border-radius:4px; }
    .axppt-toolbar { width:100%; max-width:980px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding:10px 14px; background:#111a2e; border-radius:12px; border:1px solid rgba(148,163,184,0.2); }
    .axppt-notes { width:100%; max-width:980px; background:#111a2e; border:1px solid rgba(148,163,184,0.2); border-radius:12px; padding:12px 14px; }
    .axppt-notes textarea { width:100%; background:#090d16; color:#e2e8f0; border:1px solid rgba(148,163,184,0.25); border-radius:8px; padding:8px 10px; font-size:12.5px; resize:vertical; min-height:58px; }
    .axppt-drawer { position:fixed; inset:0; background:rgba(2,6,23,0.78); z-index:9999; display:flex; align-items:center; justify-content:center; padding:20px; }
    .axppt-drawer-card { width:100%; max-width:760px; max-height:86vh; overflow-y:auto; background:#0b1120; color:#f8fafc; border:1px solid rgba(148,163,184,0.25); border-radius:16px; padding:18px; }
    .axppt-img-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:12px; margin-top:12px; }
    .axppt-img-item { border-radius:10px; overflow:hidden; border:2px solid transparent; background:#162033; cursor:pointer; }
    .axppt-img-item:hover { border-color:#38bdf8; }
    .axppt-img-item img { width:100%; aspect-ratio:16/9; object-fit:cover; display:block; }
    .axppt-present { position:fixed; inset:0; background:#020617; z-index:10000; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; }
    .axppt-progress { width:100%; max-width:980px; background:#111a2e; border-radius:10px; padding:10px 14px; font-size:12px; color:#38bdf8; border:1px solid rgba(56,189,248,0.35); display:none; }
    @media (max-width: 820px) { .axppt-body { flex-direction:column; } .axppt-rail { width:100%; flex-direction:row; overflow-x:auto; border-right:none; border-bottom:1px solid rgba(148,163,184,0.15); } .axppt-thumb { min-width:155px; } }
  `;
  document.head.appendChild(st);
}

// ============================================================================
// 16:9 SLIDE RENDERER (PUBLICATION-GRADE, MATH-AWARE, ZERO CAMOUFLAGE)
// ============================================================================
function renderSlideStageHTML(slide, palette, totalSlides, editable = true) {
  const ce = editable ? 'contenteditable="true"' : '';
  const bg = palette.bg || '#080D1A';
  const surface = palette.surface || '#111A2E';
  const ink = '#' + ensureReadableColor(palette.ink || '#F8FAFC', bg, 6.0);
  const muted = '#' + ensureReadableColor(palette.muted || '#CBD5E1', bg, 4.8);
  const surfInk = '#' + ensureReadableColor(palette.ink || '#F8FAFC', surface, 6.0);
  const surfMuted = '#' + ensureReadableColor(palette.muted || '#CBD5E1', surface, 4.6);
  const a = palette.a || '#38BDF8';
  const b = palette.b || '#A78BFA';
  const isLight = palette.mode === 'light';
  const cardBorder = isLight ? 'rgba(15,23,42,0.14)' : 'rgba(248,250,252,0.14)';
  const headFont = palette.webHeading || "'Plus Jakarta Sans','Inter',system-ui,sans-serif";
  const bodyFont = palette.webBody || "'Inter',system-ui,sans-serif";
  const safeImg = slide.imageUrl ? esc(slide.imageUrl) : '';
  const layout = slide.layout || 'split_image_text';

  const footer = `
    <div style="position:absolute;bottom:10px;left:28px;right:28px;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:${safeImg && (layout === 'title_slide' || layout === 'section_divider' || layout === 'full_image_quote' || layout === 'closing_cta') ? 'rgba(248,250,252,0.78)' : muted};pointer-events:none;z-index:5;font-family:${bodyFont};">
      <span>${esc(slide.imageAttribution ? 'Photo: ' + slide.imageAttribution : 'ArixAI 16:9 Studio')}</span>
      <span style="font-weight:700;letter-spacing:.05em;">${String(slide.slideNumber || 1).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}</span>
    </div>`;

  const topAccent = `<div style="position:absolute;top:0;left:0;right:0;height:4px;background:linear-gradient(90deg,${a},${b});z-index:6;"></div>`;

  // 1. HERO COVER / SECTION DIVIDER / CLOSING
  if (layout === 'title_slide' || layout === 'section_divider' || layout === 'closing_cta') {
    const imgBg = safeImg
      ? `<img src="${safeImg}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;" onerror="this.style.display='none'"/>
         <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 45%,rgba(6,10,20,0.62),rgba(6,10,20,0.88));z-index:1;"></div>`
      : `<div style="position:absolute;inset:0;background:radial-gradient(circle at 82% 18%,${a}30,transparent 52%),radial-gradient(circle at 12% 85%,${b}26,transparent 52%),${bg};z-index:0;"></div>`;
    const heroInk = safeImg ? '#FFFFFF' : ink;
    const heroMuted = safeImg ? '#E2E8F0' : muted;
    const glassPanel = safeImg
      ? 'background:rgba(8,13,26,0.52);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.16);border-radius:18px;padding:30px 42px;box-shadow:0 20px 50px rgba(0,0,0,0.45);'
      : '';
    const bulletsHtml = (layout === 'closing_cta' && Array.isArray(slide.bullets) && slide.bullets.length)
      ? `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:18px;">
          ${slide.bullets.slice(0, 4).map((bl, idx) => `<div data-field="bullet" data-idx="${idx}" ${ce} style="background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.24);padding:7px 14px;border-radius:999px;font-size:12px;font-weight:600;color:#fff;">${escMath(bl)}</div>`).join('')}
        </div>`
      : '';
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${heroInk};display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:42px 54px;font-family:${bodyFont};">
      ${topAccent}${imgBg}
      <div style="position:relative;z-index:2;max-width:86%;display:flex;flex-direction:column;align-items:center;${glassPanel}">
        ${slide.kicker ? `<div style="font-size:10.5px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:${a};background:${a}22;border:1px solid ${a}66;padding:4px 14px;border-radius:999px;margin-bottom:14px;">${escMath(slide.kicker)}</div>` : ''}
        <h1 data-field="title" ${ce} style="font-family:${headFont};font-size:clamp(24px,3.3vw,42px);font-weight:800;letter-spacing:-0.02em;line-height:1.12;margin:0;color:${heroInk};overflow-wrap:anywhere;">${escMath(slide.title)}</h1>
        <div style="width:56px;height:3px;border-radius:999px;background:linear-gradient(90deg,${a},${b});margin:16px 0 12px;"></div>
        ${slide.subtitle ? `<p data-field="subtitle" ${ce} style="font-size:clamp(13px,1.45vw,17px);color:${heroMuted};margin:0;max-width:88%;line-height:1.48;">${escMath(slide.subtitle)}</p>` : ''}
        ${bulletsHtml}
      </div>
      ${footer}
    </div>`;
  }

  // 2. FULL IMAGE QUOTE
  if (layout === 'full_image_quote') {
    const imgBg = safeImg
      ? `<img src="${safeImg}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;" onerror="this.style.display='none'"/>
         <div style="position:absolute;inset:0;background:linear-gradient(135deg,rgba(6,10,20,0.82),rgba(6,10,20,0.68));z-index:1;"></div>`
      : `<div style="position:absolute;inset:0;background:linear-gradient(135deg,${bg},${surface});z-index:0;"></div>`;
    const qInk = safeImg ? '#FFFFFF' : ink;
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${qInk};display:flex;flex-direction:column;justify-content:center;padding:46px 60px;font-family:${bodyFont};">
      ${topAccent}${imgBg}
      <div style="position:relative;z-index:2;max-width:88%;background:rgba(8,13,26,0.52);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.14);border-left:5px solid ${a};border-radius:14px;padding:28px 34px;">
        <div style="font-size:44px;line-height:0.8;color:${a};font-family:Georgia,serif;">“</div>
        <blockquote data-field="quote" ${ce} style="font-family:Georgia,serif;font-size:clamp(18px,2.35vw,29px);font-weight:600;font-style:italic;line-height:1.38;margin:6px 0 16px;color:${qInk};">${escMath(slide.quote || slide.title)}</blockquote>
        <div data-field="subtitle" ${ce} style="font-size:13.5px;font-weight:800;letter-spacing:.04em;color:${a};">— ${escMath(slide.quoteAuthor || slide.subtitle || 'Key Insight')}</div>
      </div>
      ${footer}
    </div>`;
  }

  // 3. SPLIT IMAGE TEXT / SPLIT TEXT IMAGE
  if (layout === 'split_image_text' || layout === 'split_text_image') {
    const imgRight = layout === 'split_image_text';
    const textCol = `
      <div style="flex:1.15;min-width:0;padding:30px 34px 36px;display:flex;flex-direction:column;justify-content:center;gap:10px;overflow:hidden;">
        ${slide.kicker ? `<div style="align-self:flex-start;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${a};background:${a}1A;padding:3px 10px;border-radius:6px;">${escMath(slide.kicker)}</div>` : ''}
        <h2 data-field="title" ${ce} style="font-family:${headFont};font-size:clamp(19px,2.25vw,28px);font-weight:800;letter-spacing:-0.015em;line-height:1.18;margin:0;color:${ink};overflow-wrap:anywhere;">${escMath(slide.title)}</h2>
        ${slide.subtitle ? `<p data-field="subtitle" ${ce} style="font-size:13px;color:${muted};margin:0;line-height:1.42;">${escMath(slide.subtitle)}</p>` : ''}
        <div style="margin-top:4px;display:flex;flex-direction:column;gap:8px;">
          ${(slide.bullets || []).slice(0, 5).map((bl, idx) => `
            <div style="display:flex;align-items:flex-start;gap:10px;background:${surface};border:1px solid ${cardBorder};border-left:3px solid ${idx % 2 === 0 ? a : b};border-radius:8px;padding:8px 12px;font-size:clamp(11.5px,1.15vw,13.5px);line-height:1.4;color:${surfInk};">
              <span style="font-size:10px;font-weight:800;color:${idx % 2 === 0 ? a : b};margin-top:2px;flex-shrink:0;">0${idx + 1}</span>
              <span data-field="bullet" data-idx="${idx}" ${ce} style="flex:1;min-width:0;overflow-wrap:anywhere;">${escMath(bl)}</span>
            </div>`).join('')}
        </div>
        ${slide.callout ? `<div data-field="callout" ${ce} style="margin-top:4px;padding:8px 12px;border-radius:8px;background:${a}1C;border:1px solid ${a}44;font-size:12px;font-weight:700;color:${ink};">${escMath(slide.callout)}</div>` : ''}
      </div>`;
    const imgCol = `
      <div style="flex:0.85;min-width:0;padding:18px ${imgRight ? '18px 28px 0' : '0 28px 18px'};display:flex;">
        <div style="width:100%;height:100%;border-radius:12px;overflow:hidden;border:1px solid ${cardBorder};background:${surface};position:relative;box-shadow:0 12px 32px rgba(0,0,0,0.28);">
          ${safeImg
            ? `<img src="${safeImg}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.display='none'"/>`
            : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;background:linear-gradient(135deg,${a}22,${b}22);color:${surfMuted};font-size:12px;">Click "Swap Live Image" to pick a real photo</div>`}
        </div>
      </div>`;
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};display:flex;flex-direction:${imgRight ? 'row' : 'row-reverse'};font-family:${bodyFont};">
      ${topAccent}${textCol}${imgCol}${footer}
    </div>`;
  }

  const headerHtml = `
    <div style="margin-bottom:14px;">
      ${slide.kicker ? `<div style="font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${a};margin-bottom:4px;">${escMath(slide.kicker)}</div>` : ''}
      <h2 data-field="title" ${ce} style="font-family:${headFont};font-size:clamp(19px,2.2vw,27px);font-weight:800;letter-spacing:-0.015em;line-height:1.18;margin:0;color:${ink};">${escMath(slide.title)}</h2>
      ${slide.subtitle ? `<p data-field="subtitle" ${ce} style="font-size:13px;color:${muted};margin:4px 0 0;">${escMath(slide.subtitle)}</p>` : ''}
    </div>`;

  // 4. KPI SPOTLIGHT
  if (layout === 'kpi_spotlight' && Array.isArray(slide.metrics) && slide.metrics.length) {
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:28px 36px 36px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${topAccent}${headerHtml}
      <div style="display:grid;grid-template-columns:repeat(${Math.min(slide.metrics.length, 4)},minmax(0,1fr));gap:14px;flex:1;align-items:stretch;">
        ${slide.metrics.slice(0, 4).map((m, idx) => `
          <div style="background:${surface};border:1px solid ${cardBorder};border-top:4px solid ${idx % 2 === 0 ? a : b};border-radius:10px;padding:18px 16px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 8px 24px rgba(0,0,0,0.18);">
            <div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:${surfMuted};">${escMath(m.label)}</div>
            <div style="font-family:${headFont};font-size:clamp(22px,2.7vw,34px);font-weight:900;color:${idx % 2 === 0 ? a : b};margin:8px 0;line-height:1.12;overflow-wrap:anywhere;">${escMath(m.value)}</div>
            <div>
              ${m.delta ? `<div style="display:inline-block;font-size:10.5px;font-weight:700;padding:3px 9px;border-radius:999px;background:${(idx % 2 === 0 ? a : b)}24;color:${idx % 2 === 0 ? a : b};margin-bottom:6px;">${escMath(m.delta)}</div>` : ''}
              ${m.note ? `<div style="font-size:12px;color:${surfMuted};line-height:1.38;">${escMath(m.note)}</div>` : ''}
            </div>
          </div>`).join('')}
      </div>
      ${slide.callout ? `<div data-field="callout" ${ce} style="margin-top:12px;padding:8px 12px;border-radius:8px;background:${surface};border-left:3px solid ${a};font-size:12px;color:${surfInk};">${escMath(slide.callout)}</div>` : ''}
      ${footer}
    </div>`;
  }

  // 5. TIMELINE ROADMAP
  if (layout === 'timeline_roadmap' && Array.isArray(slide.timeline) && slide.timeline.length) {
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:28px 36px 36px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${topAccent}${headerHtml}
      <div style="position:relative;display:grid;grid-template-columns:repeat(${Math.min(slide.timeline.length, 5)},minmax(0,1fr));gap:12px;flex:1;align-items:stretch;padding-top:10px;">
        ${slide.timeline.slice(0, 5).map((t, idx) => `
          <div style="background:${surface};border:1px solid ${cardBorder};border-top:3px solid ${idx % 2 === 0 ? a : b};border-radius:10px;padding:16px 14px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="width:24px;height:24px;border-radius:50%;background:${idx % 2 === 0 ? a : b};color:#080d1a;font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${idx + 1}</span>
              <span style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:${idx % 2 === 0 ? a : b};">${escMath(t.step)}</span>
            </div>
            <div style="font-family:${headFont};font-size:14px;font-weight:800;color:${surfInk};line-height:1.25;">${escMath(t.title)}</div>
            <div style="font-size:12px;color:${surfMuted};line-height:1.42;">${escMath(t.detail)}</div>
          </div>`).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 6. COMPARISON MATRIX
  if (layout === 'comparison_matrix' && slide.table && Array.isArray(slide.table.headers)) {
    const hdrText = '#' + ensureReadableColor('080D1A', a, 4.5);
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 36px 36px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${topAccent}${headerHtml}
      <div style="flex:1;overflow:hidden;border-radius:10px;border:1px solid ${cardBorder};background:${surface};">
        <table style="width:100%;height:100%;border-collapse:collapse;font-size:12.5px;">
          <thead>
            <tr style="background:${a};">
              ${slide.table.headers.map(h => `<th style="text-align:left;padding:10px 14px;font-weight:800;color:${hdrText};">${escMath(h)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${(slide.table.rows || []).slice(0, 6).map((row, rIdx) => `
              <tr style="background:${rIdx % 2 === 1 ? (palette.surfaceAlt || surface) : surface};">
                ${(Array.isArray(row) ? row : [row]).map((cell, cIdx) => `<td style="padding:9px 14px;color:${cIdx === 0 ? surfInk : surfMuted};font-weight:${cIdx === 0 ? 700 : 500};border-bottom:1px solid ${cardBorder};">${escMath(cell)}</td>`).join('')}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      ${footer}
    </div>`;
  }

  // 7. DATA CHART
  if (layout === 'data_chart' && slide.chart && Array.isArray(slide.chart.labels)) {
    const chartId = `axppt-chart-${slide.slideNumber || 1}-${Math.random().toString(36).slice(2, 6)}`;
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 36px 36px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${topAccent}${headerHtml}
      <div style="display:flex;gap:16px;flex:1;min-height:0;align-items:stretch;">
        <div style="flex:1.45;min-width:0;background:${surface};border:1px solid ${cardBorder};border-radius:10px;padding:14px;position:relative;">
          <canvas id="${chartId}" data-axppt-chart="${esc(JSON.stringify(slide.chart))}" data-axppt-color="${esc(a)}" data-axppt-ink="${esc(surfInk)}" style="width:100%;height:100%;"></canvas>
        </div>
        <div style="flex:0.85;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:10px;">
          ${(slide.bullets || []).slice(0, 4).map((bl, idx) => `
            <div style="background:${surface};border:1px solid ${cardBorder};border-left:3px solid ${idx % 2 === 0 ? a : b};border-radius:8px;padding:10px 12px;font-size:12px;line-height:1.42;color:${surfInk};" data-field="bullet" data-idx="${idx}" ${ce}>${escMath(bl)}</div>`).join('')}
        </div>
      </div>
      ${footer}
    </div>`;
  }

  // 8. BENTO GRID
  if (layout === 'bento_grid' && Array.isArray(slide.columns) && slide.columns.length) {
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 36px 36px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${topAccent}${headerHtml}
      <div style="display:grid;grid-template-columns:repeat(${Math.min(slide.columns.length, 4)},minmax(0,1fr));gap:14px;flex:1;">
        ${slide.columns.slice(0, 4).map((c, idx) => `
          <div style="background:${surface};border:1px solid ${cardBorder};border-top:3px solid ${idx % 2 === 0 ? a : b};border-radius:10px;padding:16px;display:flex;flex-direction:column;gap:8px;">
            ${c.tag ? `<span style="align-self:flex-start;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:${idx % 2 === 0 ? a : b};background:${(idx % 2 === 0 ? a : b)}20;padding:2px 8px;border-radius:6px;">${escMath(c.tag)}</span>` : ''}
            <div style="font-family:${headFont};font-size:15px;font-weight:800;color:${surfInk};line-height:1.25;">${escMath(c.heading)}</div>
            ${c.body ? `<div style="font-size:12px;color:${surfMuted};line-height:1.42;">${escMath(c.body)}</div>` : ''}
            ${Array.isArray(c.points) && c.points.length ? `<ul style="margin:4px 0 0;padding-left:16px;font-size:11.5px;color:${surfInk};line-height:1.45;">${c.points.slice(0, 3).map(pt => `<li>${escMath(pt)}</li>`).join('')}</ul>` : ''}
          </div>`).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 9. EXECUTIVE BRIEF / BULLET POINTS
  return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:28px 40px 38px;display:flex;flex-direction:column;font-family:${bodyFont};">
    ${topAccent}${headerHtml}
    <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:10px;">
      ${(slide.bullets || []).slice(0, 6).map((bl, idx) => `
        <div style="display:flex;align-items:flex-start;gap:12px;background:${surface};border:1px solid ${cardBorder};border-left:3px solid ${idx % 2 === 0 ? a : b};border-radius:9px;padding:10px 14px;">
          <span style="width:22px;height:22px;border-radius:6px;background:${(idx % 2 === 0 ? a : b)}25;color:${idx % 2 === 0 ? a : b};font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">0${idx + 1}</span>
          <span data-field="bullet" data-idx="${idx}" ${ce} style="font-size:13.5px;line-height:1.42;color:${surfInk};flex:1;">${escMath(bl)}</span>
        </div>`).join('')}
    </div>
    ${slide.callout ? `<div data-field="callout" ${ce} style="margin-top:12px;padding:9px 14px;border-radius:8px;background:${a}1C;border:1px solid ${a}44;font-size:12.5px;font-weight:700;color:${ink};">${escMath(slide.callout)}</div>` : ''}
    ${footer}
  </div>`;
}

function hydrateChartsInContainer(container) {
  if (typeof window === 'undefined' || typeof window.Chart === 'undefined') return;
  const canvases = container.querySelectorAll('canvas[data-axppt-chart]');
  canvases.forEach(cv => {
    try {
      const spec = JSON.parse(cv.getAttribute('data-axppt-chart') || '{}');
      const accent = cv.getAttribute('data-axppt-color') || '#38BDF8';
      const ink = cv.getAttribute('data-axppt-ink') || '#F8FAFC';
      new window.Chart(cv.getContext('2d'), {
        type: spec.type || 'bar',
        data: {
          labels: spec.labels || [],
          datasets: [{
            label: formatMathForDisplay(spec.seriesName || 'Value'),
            data: spec.values || [],
            backgroundColor: spec.type === 'doughnut'
              ? ['#38BDF8', '#A78BFA', '#34D399', '#F59E0B', '#F472B6', '#60A5FA']
              : accent + 'D9',
            borderColor: accent,
            borderWidth: 2,
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: ink, font: { size: 11, weight: '600' } } } },
          scales: spec.type === 'doughnut' ? {} : {
            x: { ticks: { color: ink, font: { size: 10.5 } }, grid: { color: 'rgba(148,163,184,0.14)' } },
            y: { ticks: { color: ink, font: { size: 10.5 } }, grid: { color: 'rgba(148,163,184,0.14)' } }
          }
        }
      });
    } catch {}
  });
}

// ============================================================================
// DUAL-PATH FAILSAFE 16:9 PPTX EXPORTER (LAYOUT_WIDE = 13.333" x 7.5")
// ============================================================================
async function transcodeToJpegDataUri(dataUri) {
  if (!dataUri || !dataUri.startsWith('data:image/')) return null;
  if (dataUri.startsWith('data:image/jpeg') || dataUri.startsWith('data:image/png')) return dataUri;
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const maxW = 1600;
          const scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        } catch { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = dataUri;
    } catch { resolve(null); }
  });
}

async function hydrateImageForPptx(url) {
  if (!url) return null;
  if (url.startsWith('data:image/')) return transcodeToJpegDataUri(url);
  try {
    const res = await fetch('/api/image-search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'proxy', url })
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.ok && data.dataUri) {
      return transcodeToJpegDataUri(data.dataUri);
    }
  } catch {}
  return null;
}

function fitFontSize(text, baseSize, maxCharsAtBase, minSize = 11) {
  const len = String(text || '').length;
  if (len <= maxCharsAtBase) return baseSize;
  const ratio = maxCharsAtBase / len;
  return Math.max(minSize, Math.round(baseSize * Math.sqrt(ratio)));
}

async function triggerServerFailsafePptx(payload, safeFileName, setProgress) {
  if (setProgress) setProgress('Switching to server-side 16:9 failsafe OOXML builder...');
  const res = await fetch('/api/pptx-export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Server failsafe PPTX export failed');
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${safeFileName}.pptx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

/**
 * Shared slide population builder — works in both Browser PptxGenJS and Node PptxGenJS verification!
 */
export function buildPptxSlidesWithPptxGen(pptx, payload, imageMap = new Map()) {
  const slides = Array.isArray(payload.slides) ? payload.slides : [];
  const palette = getPalette(payload);

  // CRITICAL: LAYOUT_WIDE is true 16:9 widescreen (13.333" x 7.5").
  // LAYOUT_16x9 in PptxGenJS is only 10" x 5.625" which clips 13.333" coordinates!
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'ArixAI Presentation Studio';
  pptx.company = 'ArixAI';
  pptx.subject = formatMathForDisplay(payload.metadata?.title || 'Presentation');

  const W = 13.333;
  const H = 7.5;
  const bgHex = hexNoHash(palette.bg, '080D1A');
  const surfHex = hexNoHash(palette.surface, '111A2E');
  const surfAltHex = hexNoHash(palette.surfaceAlt, '17233D');
  const inkHex = ensureReadableColor(palette.ink || 'F8FAFC', bgHex, 6.0);
  const mutedHex = ensureReadableColor(palette.muted || 'CBD5E1', bgHex, 4.8);
  const surfInkHex = ensureReadableColor(palette.ink || 'F8FAFC', surfHex, 6.0);
  const surfMutedHex = ensureReadableColor(palette.muted || 'CBD5E1', surfHex, 4.6);
  const accHex = hexNoHash(palette.a, '38BDF8');
  const accBHex = hexNoHash(palette.b, 'A78BFA');
  const headFace = palette.headingFont || 'Segoe UI';
  const bodyFace = palette.bodyFont || 'Segoe UI';
  const borderCol = palette.mode === 'light' ? 'CBD5E1' : '27344E';

  let warnings = 0;

  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    const slide = pptx.addSlide();
    slide.background = { color: bgHex };

    try {
      const imgData = imageMap.get(s.slideNumber) || null;
      const layout = s.layout || 'split_image_text';
      const isFullPhoto = Boolean(imgData) && ['title_slide', 'section_divider', 'full_image_quote', 'closing_cta'].includes(layout);

      // Top dual-tone editorial accent bar
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W * 0.65, h: 0.07, fill: { color: accHex }, line: { type: 'none' } });
      slide.addShape(pptx.ShapeType.rect, { x: W * 0.65, y: 0, w: W * 0.35, h: 0.07, fill: { color: accBHex }, line: { type: 'none' } });

      if (s.speakerNotes && typeof slide.addNotes === 'function') {
        slide.addNotes(formatMathForDisplay(s.speakerNotes));
      }

      const titleTxt = formatMathForDisplay(s.title || '');
      const subTxt = formatMathForDisplay(s.subtitle || '');
      const kickerTxt = formatMathForDisplay(s.kicker || '').toUpperCase();
      const calloutTxt = formatMathForDisplay(s.callout || '');

      if (layout === 'title_slide' || layout === 'section_divider' || layout === 'closing_cta') {
        if (imgData) {
          slide.addImage({ data: imgData, x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H } });
          // Deep cinematic scrim so text NEVER camouflages on bright photos
          slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: H, fill: { color: '060A14', transparency: 24 }, line: { type: 'none' } });
          // Subtle frosted center glass panel for ultra-crisp legibility
          slide.addShape(pptx.ShapeType.roundRect, {
            x: 1.2, y: 1.45, w: W - 2.4, h: 4.55, rectRadius: 0.08,
            fill: { color: '080D1A', transparency: 38 },
            line: { color: accHex, width: 1, transparency: 55 }
          });
        } else {
          // Subtle decorative corner accent bar when no photo
          slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.14, h: H, fill: { color: accHex }, line: { type: 'none' } });
        }
        const heroInk = imgData ? 'FFFFFF' : inkHex;
        const heroSub = imgData ? 'E2E8F0' : mutedHex;
        if (kickerTxt) {
          slide.addText(kickerTxt, {
            x: 1.5, y: 1.85, w: W - 3.0, h: 0.42,
            fontFace: bodyFace, fontSize: 12, bold: true, charSpacing: 3, color: accHex, align: 'center'
          });
        }
        slide.addText(titleTxt, {
          x: 1.45, y: 2.35, w: W - 2.9, h: 1.75,
          fontFace: headFace, fontSize: fitFontSize(titleTxt, 42, 42, 26), bold: true, color: heroInk, align: 'center', valign: 'middle'
        });
        // Editorial divider bar
        slide.addShape(pptx.ShapeType.rect, { x: (W - 1.4) / 2, y: 4.18, w: 1.4, h: 0.06, fill: { color: accHex }, line: { type: 'none' } });
        if (subTxt) {
          slide.addText(subTxt, {
            x: 1.65, y: 4.42, w: W - 3.3, h: 1.15,
            fontFace: bodyFace, fontSize: fitFontSize(subTxt, 18, 95, 13), color: heroSub, align: 'center', valign: 'top'
          });
        }
      } else if (layout === 'full_image_quote') {
        if (imgData) {
          slide.addImage({ data: imgData, x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H } });
          slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: H, fill: { color: '060A14', transparency: 22 }, line: { type: 'none' } });
        }
        slide.addShape(pptx.ShapeType.roundRect, {
          x: 0.9, y: 1.55, w: W - 1.8, h: 4.35, rectRadius: 0.08,
          fill: { color: imgData ? '080D1A' : surfHex, transparency: imgData ? 32 : 0 },
          line: { color: borderCol, width: 1 }
        });
        slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: 1.55, w: 0.12, h: 4.35, fill: { color: accHex }, line: { type: 'none' } });
        const qTxt = formatMathForDisplay(s.quote || s.title);
        slide.addText(`“${qTxt}”`, {
          x: 1.35, y: 1.85, w: W - 2.6, h: 2.85,
          fontFace: 'Georgia', fontSize: fitFontSize(qTxt, 28, 110, 18), italic: true, bold: true, color: imgData ? 'FFFFFF' : surfInkHex, valign: 'middle'
        });
        slide.addText(`— ${formatMathForDisplay(s.quoteAuthor || s.subtitle || 'Key Insight')}`, {
          x: 1.35, y: 4.9, w: W - 2.6, h: 0.55, fontFace: bodyFace, fontSize: 15, bold: true, color: accHex
        });
      } else if (layout === 'split_image_text' || layout === 'split_text_image') {
        const imgRight = layout === 'split_image_text';
        const textW = imgData ? 6.45 : 12.1;
        const textX = imgData ? (imgRight ? 0.6 : 6.28) : 0.6;
        const imgX = imgRight ? 7.35 : 0.55;
        if (imgData) {
          // Framed editorial photo card
          slide.addShape(pptx.ShapeType.roundRect, { x: imgX - 0.05, y: 0.52, w: 5.48, h: 6.25, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addImage({ data: imgData, x: imgX, y: 0.57, w: 5.38, h: 6.15, sizing: { type: 'cover', w: 5.38, h: 6.15 } });
        }
        if (kickerTxt) {
          slide.addText(kickerTxt, { x: textX, y: 0.48, w: textW, h: 0.32, fontFace: bodyFace, fontSize: 10.5, bold: true, charSpacing: 2, color: accHex });
        }
        slide.addText(titleTxt, {
          x: textX, y: 0.82, w: textW, h: 0.95,
          fontFace: headFace, fontSize: fitFontSize(titleTxt, 27, 42, 18), bold: true, color: inkHex, valign: 'top'
        });
        if (subTxt) {
          slide.addText(subTxt, { x: textX, y: 1.78, w: textW, h: 0.58, fontFace: bodyFace, fontSize: 13, color: mutedHex, valign: 'top' });
        }
        const bullets = Array.isArray(s.bullets) ? s.bullets.slice(0, 5) : [];
        if (bullets.length) {
          const startY = subTxt ? 2.48 : 2.0;
          const availH = calloutTxt ? 3.55 : 4.2;
          const rowH = Math.min(0.86, (availH - (bullets.length - 1) * 0.12) / bullets.length);
          bullets.forEach((b, bIdx) => {
            const ry = startY + bIdx * (rowH + 0.12);
            const accent = bIdx % 2 === 0 ? accHex : accBHex;
            slide.addShape(pptx.ShapeType.roundRect, {
              x: textX, y: ry, w: textW, h: rowH, rectRadius: 0.06,
              fill: { color: surfHex }, line: { color: borderCol, width: 0.75 }
            });
            slide.addShape(pptx.ShapeType.rect, { x: textX, y: ry, w: 0.07, h: rowH, fill: { color: accent }, line: { type: 'none' } });
            const bTxt = formatMathForDisplay(b);
            slide.addText(bTxt, {
              x: textX + 0.2, y: ry + 0.05, w: textW - 0.32, h: rowH - 0.1,
              fontFace: bodyFace, fontSize: fitFontSize(bTxt, 13.5, 95, 10.5), color: surfInkHex, valign: 'middle'
            });
          });
        }
        if (calloutTxt) {
          slide.addShape(pptx.ShapeType.roundRect, { x: textX, y: 6.18, w: textW, h: 0.58, rectRadius: 0.06, fill: { color: surfAltHex }, line: { color: accHex, width: 1 } });
          slide.addText(calloutTxt, { x: textX + 0.16, y: 6.22, w: textW - 0.32, h: 0.5, fontFace: bodyFace, fontSize: 11.5, bold: true, color: ensureReadableColor(accHex, surfAltHex, 3.8), valign: 'middle' });
        }
      } else if (layout === 'kpi_spotlight' && Array.isArray(s.metrics) && s.metrics.length) {
        if (kickerTxt) slide.addText(kickerTxt, { x: 0.6, y: 0.36, w: 12.13, h: 0.28, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 2, color: accHex });
        slide.addText(titleTxt, { x: 0.6, y: 0.64, w: 12.13, h: 0.68, fontFace: headFace, fontSize: 27, bold: true, color: inkHex });
        if (subTxt) slide.addText(subTxt, { x: 0.6, y: 1.32, w: 12.13, h: 0.42, fontFace: bodyFace, fontSize: 13, color: mutedHex });
        const count = Math.min(s.metrics.length, 4);
        const gap = 0.26;
        const cardW = (12.13 - gap * (count - 1)) / count;
        s.metrics.slice(0, count).forEach((m, idx) => {
          const cx = 0.6 + idx * (cardW + gap);
          const accent = idx % 2 === 0 ? accHex : accBHex;
          const valTxt = formatMathForDisplay(m.value || '—');
          slide.addShape(pptx.ShapeType.roundRect, { x: cx, y: 1.92, w: cardW, h: 4.55, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: cx, y: 1.92, w: cardW, h: 0.09, fill: { color: accent }, line: { type: 'none' } });
          slide.addText(formatMathForDisplay(m.label || '').toUpperCase(), { x: cx + 0.22, y: 2.22, w: cardW - 0.44, h: 0.48, fontFace: bodyFace, fontSize: 10.5, bold: true, charSpacing: 1.5, color: surfMutedHex });
          slide.addText(valTxt, { x: cx + 0.22, y: 2.85, w: cardW - 0.44, h: 1.25, fontFace: headFace, fontSize: fitFontSize(valTxt, 32, 11, 20), bold: true, color: ensureReadableColor(accent, surfHex, 3.8), valign: 'middle' });
          if (m.delta) {
            slide.addShape(pptx.ShapeType.roundRect, { x: cx + 0.22, y: 4.25, w: Math.min(cardW - 0.44, 2.3), h: 0.38, rectRadius: 0.18, fill: { color: surfAltHex }, line: { color: accent, width: 0.75 } });
            slide.addText(formatMathForDisplay(m.delta), { x: cx + 0.28, y: 4.27, w: Math.min(cardW - 0.56, 2.18), h: 0.34, fontFace: bodyFace, fontSize: 11, bold: true, color: ensureReadableColor(accent, surfAltHex, 3.8), valign: 'middle' });
          }
          if (m.note) {
            slide.addText(formatMathForDisplay(m.note), { x: cx + 0.22, y: 4.82, w: cardW - 0.44, h: 1.35, fontFace: bodyFace, fontSize: 12, color: surfMutedHex, valign: 'top' });
          }
        });
      } else if (layout === 'comparison_matrix' && s.table && Array.isArray(s.table.headers)) {
        if (kickerTxt) slide.addText(kickerTxt, { x: 0.6, y: 0.36, w: 12.13, h: 0.28, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 2, color: accHex });
        slide.addText(titleTxt, { x: 0.6, y: 0.64, w: 12.13, h: 0.68, fontFace: headFace, fontSize: 27, bold: true, color: inkHex });
        if (subTxt) slide.addText(subTxt, { x: 0.6, y: 1.3, w: 12.13, h: 0.4, fontFace: bodyFace, fontSize: 13, color: mutedHex });
        const hdrTextHex = ensureReadableColor('080D1A', accHex, 4.5);
        const rows = [
          s.table.headers.map(h => ({ text: formatMathForDisplay(h), options: { bold: true, fill: { color: accHex }, color: hdrTextHex, fontFace: bodyFace, fontSize: 12.5, margin: [6, 10, 6, 10] } })),
          ...(s.table.rows || []).slice(0, 6).map((r, rIdx) => {
            const rowBg = rIdx % 2 === 1 ? surfAltHex : surfHex;
            return (Array.isArray(r) ? r : [r]).map((cell, ci) => ({
              text: formatMathForDisplay(cell),
              options: {
                fill: { color: rowBg },
                color: ci === 0 ? ensureReadableColor(inkHex, rowBg, 6.0) : ensureReadableColor(mutedHex, rowBg, 4.8),
                bold: ci === 0,
                fontFace: bodyFace,
                fontSize: 11.5,
                margin: [6, 10, 6, 10]
              }
            }));
          })
        ];
        slide.addTable(rows, { x: 0.6, y: 1.82, w: 12.13, h: 4.95, border: { pt: 0.6, color: borderCol }, valign: 'middle' });
      } else if (layout === 'data_chart' && s.chart && Array.isArray(s.chart.labels)) {
        if (kickerTxt) slide.addText(kickerTxt, { x: 0.6, y: 0.36, w: 12.13, h: 0.28, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 2, color: accHex });
        slide.addText(titleTxt, { x: 0.6, y: 0.64, w: 12.13, h: 0.68, fontFace: headFace, fontSize: 27, bold: true, color: inkHex });
        if (subTxt) slide.addText(subTxt, { x: 0.6, y: 1.3, w: 12.13, h: 0.4, fontFace: bodyFace, fontSize: 13, color: mutedHex });
        // Framed chart container
        slide.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 1.82, w: 7.55, h: 5.0, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
        const chartType = s.chart.type === 'line' ? pptx.ChartType.line : (s.chart.type === 'doughnut' ? pptx.ChartType.doughnut : pptx.ChartType.bar);
        slide.addChart(chartType, [{ name: formatMathForDisplay(s.chart.seriesName || 'Value'), labels: s.chart.labels.map(formatMathForDisplay), values: s.chart.values }], {
          x: 0.78, y: 1.98, w: 7.2, h: 4.68,
          chartColors: [accHex, accBHex, '34D399', 'F59E0B', 'F472B6'],
          showLegend: true, legendPos: 'b', legendColor: surfInkHex,
          showValue: true, dataLabelColor: surfInkHex, dataLabelFontSize: 10,
          catAxisLabelColor: surfInkHex, catAxisLabelFontSize: 10,
          valAxisLabelColor: surfMutedHex, valAxisLabelFontSize: 10,
          valGridLine: { color: borderCol, style: 'dash' }
        });
        const cBullets = Array.isArray(s.bullets) ? s.bullets.slice(0, 4) : [];
        if (cBullets.length) {
          const rH = Math.min(1.12, (5.0 - (cBullets.length - 1) * 0.14) / cBullets.length);
          cBullets.forEach((b, bIdx) => {
            const ry = 1.82 + bIdx * (rH + 0.14);
            const accent = bIdx % 2 === 0 ? accHex : accBHex;
            slide.addShape(pptx.ShapeType.roundRect, { x: 8.4, y: ry, w: 4.33, h: rH, rectRadius: 0.06, fill: { color: surfHex }, line: { color: borderCol, width: 0.75 } });
            slide.addShape(pptx.ShapeType.rect, { x: 8.4, y: ry, w: 0.07, h: rH, fill: { color: accent }, line: { type: 'none' } });
            slide.addText(formatMathForDisplay(b), { x: 8.6, y: ry + 0.06, w: 4.02, h: rH - 0.12, fontFace: bodyFace, fontSize: 12, color: surfInkHex, valign: 'middle' });
          });
        }
      } else if (layout === 'timeline_roadmap' && Array.isArray(s.timeline) && s.timeline.length) {
        if (kickerTxt) slide.addText(kickerTxt, { x: 0.6, y: 0.36, w: 12.13, h: 0.28, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 2, color: accHex });
        slide.addText(titleTxt, { x: 0.6, y: 0.64, w: 12.13, h: 0.68, fontFace: headFace, fontSize: 27, bold: true, color: inkHex });
        if (subTxt) slide.addText(subTxt, { x: 0.6, y: 1.3, w: 12.13, h: 0.4, fontFace: bodyFace, fontSize: 13, color: mutedHex });
        const cnt = Math.min(s.timeline.length, 5);
        const gap = 0.22;
        const cw = (12.13 - gap * (cnt - 1)) / cnt;
        // Horizontal connecting timeline rail
        slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: 2.22, w: 11.53, h: 0.04, fill: { color: accHex }, line: { type: 'none' } });
        s.timeline.slice(0, cnt).forEach((t, idx) => {
          const cx = 0.6 + idx * (cw + gap);
          const accent = idx % 2 === 0 ? accHex : accBHex;
          // Circular milestone node
          slide.addShape(pptx.ShapeType.ellipse, { x: cx + (cw - 0.52) / 2, y: 1.98, w: 0.52, h: 0.52, fill: { color: accent }, line: { color: bgHex, width: 2 } });
          slide.addText(String(idx + 1), { x: cx + (cw - 0.52) / 2, y: 1.98, w: 0.52, h: 0.52, fontFace: bodyFace, fontSize: 13, bold: true, color: '080D1A', align: 'center', valign: 'middle' });
          // Card below node
          slide.addShape(pptx.ShapeType.roundRect, { x: cx, y: 2.7, w: cw, h: 4.05, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: cx, y: 2.7, w: cw, h: 0.07, fill: { color: accent }, line: { type: 'none' } });
          slide.addText(formatMathForDisplay(t.step || `Phase ${idx + 1}`).toUpperCase(), { x: cx + 0.18, y: 2.92, w: cw - 0.36, h: 0.34, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 1.5, color: ensureReadableColor(accent, surfHex, 3.8) });
          slide.addText(formatMathForDisplay(t.title || ''), { x: cx + 0.18, y: 3.3, w: cw - 0.36, h: 0.82, fontFace: headFace, fontSize: 14, bold: true, color: surfInkHex, valign: 'top' });
          slide.addText(formatMathForDisplay(t.detail || ''), { x: cx + 0.18, y: 4.18, w: cw - 0.36, h: 2.35, fontFace: bodyFace, fontSize: 11.5, color: surfMutedHex, valign: 'top' });
        });
      } else if (layout === 'bento_grid' && Array.isArray(s.columns) && s.columns.length) {
        if (kickerTxt) slide.addText(kickerTxt, { x: 0.6, y: 0.36, w: 12.13, h: 0.28, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 2, color: accHex });
        slide.addText(titleTxt, { x: 0.6, y: 0.64, w: 12.13, h: 0.68, fontFace: headFace, fontSize: 27, bold: true, color: inkHex });
        if (subTxt) slide.addText(subTxt, { x: 0.6, y: 1.3, w: 12.13, h: 0.4, fontFace: bodyFace, fontSize: 13, color: mutedHex });
        const cnt = Math.min(s.columns.length, 4);
        const gap = 0.24;
        const cw = (12.13 - gap * (cnt - 1)) / cnt;
        s.columns.slice(0, cnt).forEach((c, idx) => {
          const cx = 0.6 + idx * (cw + gap);
          const accent = idx % 2 === 0 ? accHex : accBHex;
          slide.addShape(pptx.ShapeType.roundRect, { x: cx, y: 1.88, w: cw, h: 4.88, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: cx, y: 1.88, w: cw, h: 0.08, fill: { color: accent }, line: { type: 'none' } });
          if (c.tag) {
            slide.addText(formatMathForDisplay(c.tag).toUpperCase(), { x: cx + 0.2, y: 2.12, w: cw - 0.4, h: 0.32, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 1.5, color: ensureReadableColor(accent, surfHex, 3.8) });
          }
          slide.addText(formatMathForDisplay(c.heading || ''), { x: cx + 0.2, y: 2.5, w: cw - 0.4, h: 0.8, fontFace: headFace, fontSize: 15.5, bold: true, color: surfInkHex, valign: 'top' });
          const bodyTxt = [c.body, ...(Array.isArray(c.points) ? c.points.map(pt => '• ' + pt) : [])].filter(Boolean).map(formatMathForDisplay).join('\n\n');
          slide.addText(bodyTxt, { x: cx + 0.2, y: 3.38, w: cw - 0.4, h: 3.15, fontFace: bodyFace, fontSize: 12, color: surfMutedHex, valign: 'top' });
        });
      } else {
        if (kickerTxt) slide.addText(kickerTxt, { x: 0.6, y: 0.36, w: 12.13, h: 0.28, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 2, color: accHex });
        slide.addText(titleTxt, { x: 0.6, y: 0.64, w: 12.13, h: 0.72, fontFace: headFace, fontSize: 28, bold: true, color: inkHex });
        if (subTxt) slide.addText(subTxt, { x: 0.6, y: 1.36, w: 12.13, h: 0.44, fontFace: bodyFace, fontSize: 13.5, color: mutedHex });
        const bullets = Array.isArray(s.bullets) ? s.bullets.slice(0, 6) : [];
        if (bullets.length) {
          const rH = Math.min(0.78, (4.7 - (bullets.length - 1) * 0.12) / bullets.length);
          bullets.forEach((b, bIdx) => {
            const ry = 1.95 + bIdx * (rH + 0.12);
            const accent = bIdx % 2 === 0 ? accHex : accBHex;
            slide.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: ry, w: 12.13, h: rH, rectRadius: 0.06, fill: { color: surfHex }, line: { color: borderCol, width: 0.75 } });
            slide.addShape(pptx.ShapeType.rect, { x: 0.6, y: ry, w: 0.08, h: rH, fill: { color: accent }, line: { type: 'none' } });
            slide.addText(formatMathForDisplay(b), { x: 0.85, y: ry + 0.04, w: 11.7, h: rH - 0.08, fontFace: bodyFace, fontSize: 14, color: surfInkHex, valign: 'middle' });
          });
        }
      }

      // Crisp Footer strictly inside 7.5" height
      const footerCol = isFullPhoto ? 'CBD5E1' : mutedHex;
      slide.addText(
        `${s.imageAttribution ? 'Photo: ' + s.imageAttribution + '   •   ' : 'ArixAI Studio   •   '}${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`,
        { x: 0.6, y: 7.06, w: 12.13, h: 0.3, fontFace: bodyFace, fontSize: 9.5, color: footerCol, align: 'right' }
      );
    } catch (slideErr) {
      warnings++;
      console.warn('[ArixPPTStudio] Per-slide fallback triggered on slide', i + 1, slideErr);
      slide.addText(formatMathForDisplay(s.title || `Slide ${i + 1}`), { x: 0.7, y: 1.2, w: 11.9, h: 1.2, fontFace: headFace, fontSize: 28, bold: true, color: inkHex });
      if (Array.isArray(s.bullets) && s.bullets.length) {
        slide.addText(s.bullets.map(formatMathForDisplay).join('\n• '), { x: 0.7, y: 2.6, w: 11.9, h: 3.8, fontFace: bodyFace, fontSize: 15, color: mutedHex });
      }
    }
  }
  return warnings;
}

export async function exportFailsafePPTX(artifactId, onProgress) {
  const raw = window.ARTIFACT_STORE && window.ARTIFACT_STORE[artifactId];
  if (!raw) {
    notify('Presentation data not found.');
    return;
  }
  const payload = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const slides = Array.isArray(payload.slides) ? payload.slides : [];
  const safeFileName = String(payload.metadata?.title || 'ArixAI_Presentation')
    .replace(/[^a-zA-Z0-9_\-\s]/g, '').trim().replace(/\s+/g, '_').slice(0, 64) || 'ArixAI_Presentation';

  const setProgress = (msg) => {
    if (typeof onProgress === 'function') onProgress(msg);
  };

  setProgress(`Preparing 16:9 widescreen export for ${slides.length} slides...`);
  notify('Building 16:9 Publication-Grade .PPTX...');

  try {
    const PptxCtor = window.PptxGenJS || window.pptxgen;
    if (typeof PptxCtor !== 'function') {
      await triggerServerFailsafePptx(payload, safeFileName, setProgress);
      setProgress('Exported via Server Failsafe (16:9 Native OOXML).');
      notify('16:9 PPTX Exported Successfully!');
      return;
    }

    const pptx = new PptxCtor();
    const imageMap = new Map();
    const imgSlides = slides.filter(s => Boolean(s.imageUrl));
    if (imgSlides.length) {
      setProgress(`Hydrating ${imgSlides.length} live-searched images (CORS-safe proxy)...`);
      await Promise.all(imgSlides.map(async (s) => {
        const uri = await hydrateImageForPptx(s.imageUrl);
        if (uri) imageMap.set(s.slideNumber, uri);
      }));
    }

    setProgress(`Rendering ${slides.length} slides on 13.333" × 7.5" 16:9 master...`);
    const warnings = buildPptxSlidesWithPptxGen(pptx, payload, imageMap);

    setProgress('Finalizing 16:9 .pptx package...');
    await pptx.writeFile({ fileName: `${safeFileName}.pptx` });
    setProgress(warnings ? `Exported 16:9 PPTX (${warnings} slide degraded cleanly).` : 'Exported 16:9 Native Editable PPTX!');
    notify('16:9 PPTX Exported Successfully!');
  } catch (err) {
    console.warn('[ArixPPTStudio] Primary browser PPTX failed, invoking server failsafe:', err);
    try {
      await triggerServerFailsafePptx(payload, safeFileName, setProgress);
      setProgress('Exported via Server Failsafe (16:9 Native OOXML).');
      notify('16:9 PPTX Exported via Failsafe!');
    } catch (fallbackErr) {
      console.error('[ArixPPTStudio] Failsafe export failed:', fallbackErr);
      setProgress('Export failed. Try Export 16:9 HTML or PDF.');
      notify('PPTX Export Failed');
    }
  }
}

export function exportStandaloneHtml(payload) {
  const palette = getPalette(payload);
  const slides = payload.slides || [];
  const title = payload.metadata?.title || 'ArixAI Presentation';
  const slidesMarkup = slides.map((s, idx) =>
    `<section class="slide-page" data-idx="${idx}">${renderSlideStageHTML(s, palette, slides.length, false)}</section>`
  ).join('\n');
  const doc = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
  <style>
    *{box-sizing:border-box} body{margin:0;background:#070b14;font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;gap:28px;padding:28px;}
    .slide-page{width:min(1120px,95vw);aspect-ratio:16/9;border-radius:14px;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.5);}
    @media print { @page { size: 13.333in 7.5in landscape; margin: 0; } body{padding:0;gap:0;background:#000;} .slide-page{width:13.333in;height:7.5in;border-radius:0;box-shadow:none;page-break-after:always;} }
  </style></head><body>${slidesMarkup}</body></html>`;
  const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${title.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim().replace(/\s+/g, '_') || 'Presentation'}_16x9.html`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

export function exportPrintPdf16x9(payload) {
  const palette = getPalette(payload);
  const slides = payload.slides || [];
  const title = payload.metadata?.title || 'ArixAI Presentation';
  const win = window.open('', '_blank');
  if (!win) { notify('Please allow popups to print 16:9 PDF.'); return; }
  const slidesMarkup = slides.map(s => `<section class="slide-page">${renderSlideStageHTML(s, palette, slides.length, false)}</section>`).join('');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
  <style>*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;} @page{size:13.333in 7.5in landscape;margin:0;} body{margin:0;background:#000;font-family:Inter,system-ui,sans-serif;} .slide-page{width:13.333in;height:7.5in;overflow:hidden;page-break-after:always;}</style>
  </head><body>${slidesMarkup}<script>window.onload=function(){setTimeout(function(){window.print();},450);};<\/script></body></html>`);
  win.document.close();
}

// ============================================================================
// INTERACTIVE LIVE SLIDE STUDIO CONTROLLER
// ============================================================================
export function mountPresentationStudio(container, artifactId, initialPayload) {
  if (!container) return;
  injectStudioStyles();

  const payload = JSON.parse(JSON.stringify(initialPayload || { metadata: { title: 'Presentation' }, slides: [] }));
  if (!Array.isArray(payload.slides) || !payload.slides.length) {
    payload.slides = [{ slideNumber: 1, layout: 'title_slide', title: payload.metadata?.title || 'Untitled Presentation', subtitle: 'Click to edit' }];
  }

  let activeIdx = 0;

  function persist() {
    payload.metadata = payload.metadata || {};
    payload.metadata.slideCount = payload.slides.length;
    payload.slides.forEach((s, i) => { s.slideNumber = i + 1; });
    if (window.ARTIFACT_STORE && artifactId) {
      window.ARTIFACT_STORE[artifactId] = JSON.stringify(payload);
    }
  }

  function openImageSwapperDrawer(slideIdx) {
    const s = payload.slides[slideIdx];
    const overlay = document.createElement('div');
    overlay.className = 'axppt-drawer';
    overlay.innerHTML = `
      <div class="axppt-drawer-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <div style="font-size:15px;font-weight:800;">Live Image Search — Slide ${slideIdx + 1}</div>
            <div style="font-size:11.5px;color:#94a3b8;">Strictly real web photography &amp; diagrams (Wikimedia, Openverse, Unsplash, Pexels, Tavily). Zero AI generation.</div>
          </div>
          <button type="button" class="axppt-btn" id="axppt-close-img">Close</button>
        </div>
        <div style="display:flex;gap:8px;">
          <input id="axppt-img-q" type="text" value="${esc(s.imageQuery || s.title || '')}" placeholder="Search real photos..." style="flex:1;padding:9px 12px;border-radius:10px;background:#162033;color:#fff;border:1px solid rgba(148,163,184,0.3);font-size:13px;"/>
          <button type="button" class="axppt-btn axppt-btn-primary" id="axppt-img-go">Search Live</button>
        </div>
        <div id="axppt-img-status" style="font-size:12px;color:#94a3b8;margin-top:8px;"></div>
        <div class="axppt-img-grid" id="axppt-img-results"></div>
      </div>`;
    document.body.appendChild(overlay);

    const grid = overlay.querySelector('#axppt-img-results');
    const status = overlay.querySelector('#axppt-img-status');
    const input = overlay.querySelector('#axppt-img-q');

    function renderCandidates(list) {
      grid.innerHTML = '';
      if (!list.length) {
        status.textContent = 'No live images found for that query. Try simpler, concrete visual keywords.';
        return;
      }
      status.textContent = `Showing ${list.length} real web images. Click any photo to apply immediately:`;
      list.forEach(img => {
        const card = document.createElement('div');
        card.className = 'axppt-img-item';
        card.innerHTML = `<img src="${esc(img.thumbUrl || img.url)}" alt="${esc(img.title || '')}" loading="lazy"/>
          <div style="padding:7px 9px;font-size:10.5px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(img.source || 'Live')} • ${esc(img.title || 'Photo')}</div>`;
        card.onclick = () => {
          s.imageUrl = img.url;
          s.imageAttribution = img.attribution || img.source || 'Live Web Image';
          s.imageSource = img.source || 'Live Image Search';
          s.imageQuery = input.value.trim();
          persist();
          overlay.remove();
          render();
          notify('Slide image updated!');
        };
        grid.appendChild(card);
      });
    }

    if (Array.isArray(s.imageCandidates) && s.imageCandidates.length) renderCandidates(s.imageCandidates);

    async function doSearch() {
      const q = input.value.trim();
      if (!q) return;
      status.textContent = 'Searching live image providers...';
      try {
        const res = await fetch('/api/image-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'search', query: q, orientation: 'landscape', count: 10 })
        });
        const data = await res.json();
        const imgs = Array.isArray(data.images) ? data.images : [];
        s.imageCandidates = imgs;
        renderCandidates(imgs);
      } catch {
        status.textContent = 'Live image search failed. Please retry.';
      }
    }

    overlay.querySelector('#axppt-img-go').onclick = doSearch;
    input.onkeydown = (e) => { if (e.key === 'Enter') doSearch(); };
    overlay.querySelector('#axppt-close-img').onclick = () => overlay.remove();
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    if (!s.imageCandidates || !s.imageCandidates.length) doSearch();
  }

  function openPresenterMode() {
    let pIdx = activeIdx;
    const startMs = Date.now();
    const overlay = document.createElement('div');
    overlay.className = 'axppt-present';
    document.body.appendChild(overlay);

    function draw() {
      const palette = getPalette(payload);
      const s = payload.slides[pIdx];
      const elapsedSec = Math.floor((Date.now() - startMs) / 1000);
      const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
      const ss = String(elapsedSec % 60).padStart(2, '0');
      overlay.innerHTML = `
        <div style="width:min(1180px,94vw);aspect-ratio:16/9;border-radius:14px;overflow:hidden;box-shadow:0 30px 90px rgba(0,0,0,0.75);">
          ${renderSlideStageHTML(s, palette, payload.slides.length, false)}
        </div>
        <div style="width:min(1180px,94vw);display:flex;justify-content:space-between;align-items:center;margin-top:14px;color:#cbd5e1;font-size:12.5px;gap:12px;">
          <div style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><strong>Notes:</strong> ${escMath(s.speakerNotes || '—')}</div>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
            <span style="color:#94a3b8;">${mm}:${ss}</span>
            <button type="button" class="axppt-btn" id="axppt-p-prev">← Prev</button>
            <span>${pIdx + 1} / ${payload.slides.length}</span>
            <button type="button" class="axppt-btn" id="axppt-p-next">Next →</button>
            <button type="button" class="axppt-btn" id="axppt-p-exit">Exit (Esc)</button>
          </div>
        </div>`;
      hydrateChartsInContainer(overlay);
      overlay.querySelector('#axppt-p-prev').onclick = () => { if (pIdx > 0) { pIdx--; draw(); } };
      overlay.querySelector('#axppt-p-next').onclick = () => { if (pIdx < payload.slides.length - 1) { pIdx++; draw(); } };
      overlay.querySelector('#axppt-p-exit').onclick = cleanup;
    }

    function onKey(e) {
      if (e.key === 'Escape') cleanup();
      else if (e.key === 'ArrowRight' || e.key === ' ') { if (pIdx < payload.slides.length - 1) { pIdx++; draw(); } }
      else if (e.key === 'ArrowLeft') { if (pIdx > 0) { pIdx--; draw(); } }
    }
    function cleanup() {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
    }
    document.addEventListener('keydown', onKey);
    draw();
  }

  async function aiRefineSlide(instruction) {
    const s = payload.slides[activeIdx];
    notify('AI refining slide...');
    try {
      const res = await fetch('/api/presentation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'edit_slide',
          slide: s,
          instruction,
          topic: payload.metadata?.topic || payload.metadata?.title || ''
        })
      });
      const data = await res.json();
      if (data && data.ok && data.slide) {
        payload.slides[activeIdx] = data.slide;
        persist();
        render();
        notify('Slide refined!');
      } else {
        notify(data?.error || 'Could not refine slide');
      }
    } catch {
      notify('Slide refine request failed');
    }
  }

  function render() {
    const palette = getPalette(payload);
    if (activeIdx >= payload.slides.length) activeIdx = payload.slides.length - 1;
    if (activeIdx < 0) activeIdx = 0;
    const s = payload.slides[activeIdx];

    container.innerHTML = `
      <div class="axppt-root">
        <div class="axppt-topbar">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <span style="background:#f59e0b22;color:#fbbf24;border:1px solid #f59e0b55;padding:4px 9px;border-radius:8px;font-size:11px;font-weight:800;">16:9 STUDIO</span>
            <div id="axppt-deck-title" contenteditable="true" style="font-size:15px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:300px;">${escMath(payload.metadata?.title || 'Presentation')}</div>
            <span style="font-size:11.5px;color:#94a3b8;">${payload.slides.length} slides • Live Image Search Only</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <select id="axppt-theme-sel" class="axppt-btn" style="padding:6px 10px;">
              ${STUDIO_THEMES.map(t => `<option value="${t.id}" ${t.id === palette.id ? 'selected' : ''}>Theme: ${esc(t.name)}</option>`).join('')}
            </select>
            <button type="button" class="axppt-btn" id="axppt-present-btn">▶ Present</button>
            <button type="button" class="axppt-btn" id="axppt-pdf-btn">16:9 PDF</button>
            <button type="button" class="axppt-btn" id="axppt-html-btn">HTML</button>
            <button type="button" class="axppt-btn axppt-btn-primary" id="axppt-pptx-btn">⬇ Export 16:9 PPTX</button>
          </div>
        </div>

        <div class="axppt-body">
          <aside class="axppt-rail" id="axppt-rail">
            ${payload.slides.map((sl, idx) => `
              <div class="axppt-thumb ${idx === activeIdx ? 'active' : ''}" data-slide-idx="${idx}">
                <div class="axppt-thumb-mini" style="background:${palette.bg};color:${palette.ink};border-top:2px solid ${palette.a};">
                  <div style="font-weight:700;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${escMath(sl.title || 'Slide ' + (idx + 1))}</div>
                  <div style="display:flex;justify-content:space-between;color:${palette.muted};font-size:8px;">
                    <span>${esc(LAYOUT_LABELS[sl.layout] || sl.layout)}</span>
                    <span>#${idx + 1}</span>
                  </div>
                </div>
              </div>`).join('')}
            <button type="button" class="axppt-btn" id="axppt-add-slide" style="justify-content:center;">+ Add Slide</button>
          </aside>

          <main class="axppt-main">
            <div class="axppt-progress" id="axppt-export-progress"></div>

            <div class="axppt-toolbar">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                <span style="font-size:12px;font-weight:700;color:#94a3b8;">Slide ${activeIdx + 1}/${payload.slides.length}</span>
                <select id="axppt-layout-sel" class="axppt-btn" style="padding:5px 8px;">
                  ${Object.entries(LAYOUT_LABELS).map(([k, lbl]) => `<option value="${k}" ${s.layout === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
                </select>
                <button type="button" class="axppt-btn" id="axppt-swap-img">🖼 Swap Live Image</button>
                <button type="button" class="axppt-btn" id="axppt-ai-concise">✨ AI Concise</button>
                <button type="button" class="axppt-btn" id="axppt-ai-visual">✨ AI More Visual</button>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="axppt-btn" id="axppt-move-up" title="Move Up">↑</button>
                <button type="button" class="axppt-btn" id="axppt-move-dn" title="Move Down">↓</button>
                <button type="button" class="axppt-btn" id="axppt-dup-slide" title="Duplicate">⧉</button>
                <button type="button" class="axppt-btn" id="axppt-del-slide" title="Delete" style="color:#f87171;">✕</button>
              </div>
            </div>

            <div class="axppt-stage-wrap">
              <div class="axppt-stage" id="axppt-stage">${renderSlideStageHTML(s, palette, payload.slides.length, true)}</div>
            </div>

            <div class="axppt-notes">
              <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8;margin-bottom:6px;">Speaker Notes (Exported to Native PowerPoint Notes)</div>
              <textarea id="axppt-notes-input" placeholder="Add presenter notes for this slide...">${esc(s.speakerNotes || '')}</textarea>
            </div>
          </main>
        </div>
      </div>`;

    hydrateChartsInContainer(container);

    const titleEl = container.querySelector('#axppt-deck-title');
    titleEl.onblur = () => { payload.metadata.title = titleEl.innerText.trim() || 'Presentation'; persist(); };
    container.querySelectorAll('.axppt-thumb').forEach(el => {
      el.onclick = () => { activeIdx = Number(el.getAttribute('data-slide-idx')) || 0; render(); };
    });

    const stage = container.querySelector('#axppt-stage');
    stage.querySelectorAll('[contenteditable="true"]').forEach(el => {
      el.onblur = () => {
        const field = el.getAttribute('data-field');
        const val = el.innerText.trim();
        if (field === 'title') s.title = val;
        else if (field === 'subtitle') s.subtitle = val;
        else if (field === 'quote') s.quote = val;
        else if (field === 'callout') s.callout = val;
        else if (field === 'bullet') {
          const bIdx = Number(el.getAttribute('data-idx'));
          if (!Array.isArray(s.bullets)) s.bullets = [];
          if (Number.isInteger(bIdx) && bIdx >= 0) s.bullets[bIdx] = val;
        }
        persist();
      };
    });

    container.querySelector('#axppt-notes-input').oninput = (e) => { s.speakerNotes = e.target.value; persist(); };
    container.querySelector('#axppt-theme-sel').onchange = (e) => {
      const next = STUDIO_THEMES.find(t => t.id === e.target.value);
      if (next) {
        payload.metadata.themeId = next.id;
        payload.metadata.themeName = next.name;
        payload.metadata.palette = next;
        persist();
        render();
      }
    };
    container.querySelector('#axppt-layout-sel').onchange = (e) => { s.layout = e.target.value; persist(); render(); };
    container.querySelector('#axppt-swap-img').onclick = () => openImageSwapperDrawer(activeIdx);
    container.querySelector('#axppt-ai-concise').onclick = () => aiRefineSlide('Make the wording sharper, punchier, and more executive-ready with zero filler.');
    container.querySelector('#axppt-ai-visual').onclick = () => aiRefineSlide('Upgrade this slide into a stronger visual or structured data layout (KPI, bento grid, timeline, or split photo) with a crisp real-world photo query.');
    container.querySelector('#axppt-present-btn').onclick = openPresenterMode;
    container.querySelector('#axppt-pdf-btn').onclick = () => exportPrintPdf16x9(payload);
    container.querySelector('#axppt-html-btn').onclick = () => exportStandaloneHtml(payload);
    container.querySelector('#axppt-pptx-btn').onclick = async () => {
      const prog = container.querySelector('#axppt-export-progress');
      prog.style.display = 'block';
      await exportFailsafePPTX(artifactId, (m) => { prog.textContent = m; });
    };

    container.querySelector('#axppt-add-slide').onclick = () => {
      payload.slides.splice(activeIdx + 1, 0, {
        slideNumber: activeIdx + 2,
        layout: 'split_image_text',
        kicker: 'NEW SLIDE',
        title: 'New Slide Title',
        subtitle: 'Click to edit subtitle',
        bullets: ['First key point', 'Second key point', 'Third key point'],
        speakerNotes: '',
        imageQuery: payload.metadata?.topic || 'modern editorial photography'
      });
      activeIdx++;
      persist();
      render();
    };
    container.querySelector('#axppt-dup-slide').onclick = () => {
      payload.slides.splice(activeIdx + 1, 0, JSON.parse(JSON.stringify(s)));
      activeIdx++;
      persist();
      render();
    };
    container.querySelector('#axppt-move-up').onclick = () => {
      if (activeIdx <= 0) return;
      [payload.slides[activeIdx - 1], payload.slides[activeIdx]] = [payload.slides[activeIdx], payload.slides[activeIdx - 1]];
      activeIdx--;
      persist();
      render();
    };
    container.querySelector('#axppt-move-dn').onclick = () => {
      if (activeIdx >= payload.slides.length - 1) return;
      [payload.slides[activeIdx + 1], payload.slides[activeIdx]] = [payload.slides[activeIdx], payload.slides[activeIdx + 1]];
      activeIdx++;
      persist();
      render();
    };
    container.querySelector('#axppt-del-slide').onclick = () => {
      if (payload.slides.length <= 1) { notify('Cannot delete the only slide.'); return; }
      payload.slides.splice(activeIdx, 1);
      if (activeIdx >= payload.slides.length) activeIdx = payload.slides.length - 1;
      persist();
      render();
    };
  }

  persist();
  render();
}

export const ArixPPTStudio = {
  STUDIO_THEMES,
  LAYOUT_LABELS,
  formatMathForDisplay,
  ensureReadableColor,
  buildPptxSlidesWithPptxGen,
  mountPresentationStudio,
  exportFailsafePPTX,
  exportStandaloneHtml,
  exportPrintPdf16x9
};

if (typeof window !== 'undefined') {
  window.ArixPPTStudio = ArixPPTStudio;
}
