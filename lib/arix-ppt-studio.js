// ============================================================================
// ARIX LIVE SLIDE STUDIO — V9 (Bespoke 20-Archetype Visual Engine + Failsafe)
// - Live Custom Design DNA (bespoke per-deck colors, fonts, motifs + live editor)
// - 20 Publication-Grade 16:9 Visual Archetypes (HTML Studio + Native PPTX)
// - True 16:9 Widescreen Lock (LAYOUT_WIDE = 13.333" x 7.5") — ZERO clipping
// - Native Math & Scientific Typography Renderer (Unicode superscripts,
//   subscripts, Greek symbols, LaTeX-to-Unicode for PPTX + Web UI)
// - WCAG Contrast Guard (ensureReadableColor + deep editorial scrims)
// - 100% Keyless Live Image Search (/api/image-search) — ZERO AI generation
// - Undo/Redo Stack, Custom AI Slide Prompt Bar, Multi-Photo Collage Swapper,
//   Pro Presenter Mode 2.0, Interactive HTML Export 2.0, Dual-Path Failsafe PPTX
// ============================================================================

const STUDIO_THEMES = [
  { id: 'obsidian-aurora', name: 'Obsidian Aurora', mode: 'dark', bg: '#080D1A', surface: '#111A2E', surfaceAlt: '#17233D', ink: '#F8FAFC', muted: '#CBD5E1', a: '#38BDF8', b: '#A78BFA', c: '#34D399', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', webHeading: "'Plus Jakarta Sans','Inter',system-ui,sans-serif", webBody: "'Inter',system-ui,sans-serif", motif: 'aurora', radius: 12 },
  { id: 'swiss-paper', name: 'Swiss Editorial', mode: 'light', bg: '#FFFFFF', surface: '#F8FAFC', surfaceAlt: '#F1F5F9', ink: '#0F172A', muted: '#475569', a: '#1D4ED8', b: '#0F766E', c: '#B45309', headingFont: 'Georgia', bodyFont: 'Segoe UI', webHeading: "'Georgia','Times New Roman',serif", webBody: "'Inter',system-ui,sans-serif", motif: 'editorial_rule', radius: 10 },
  { id: 'deep-cobalt', name: 'Deep Cobalt', mode: 'dark', bg: '#061121', surface: '#0E1F3A', surfaceAlt: '#152B4D', ink: '#F8FAFC', muted: '#CBD5E1', a: '#60A5FA', b: '#2DD4BF', c: '#C084FC', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', webHeading: "'Plus Jakarta Sans','Inter',system-ui,sans-serif", webBody: "'Inter',system-ui,sans-serif", motif: 'grid', radius: 10 },
  { id: 'executive-gold', name: 'Executive Gold', mode: 'dark', bg: '#0F0C08', surface: '#1C1610', surfaceAlt: '#261E16', ink: '#FFFDF7', muted: '#DDD2BE', a: '#F59E0B', b: '#FBBF24', c: '#FB923C', headingFont: 'Georgia', bodyFont: 'Segoe UI', webHeading: "'Georgia','Times New Roman',serif", webBody: "'Inter',system-ui,sans-serif", motif: 'editorial_rule', radius: 8 },
  { id: 'forest-ink', name: 'Forest Ink', mode: 'dark', bg: '#06130E', surface: '#0D221A', surfaceAlt: '#133025', ink: '#F0FDF4', muted: '#C7E2D6', a: '#34D399', b: '#22D3EE', c: '#A3E635', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', webHeading: "'Plus Jakarta Sans','Inter',system-ui,sans-serif", webBody: "'Inter',system-ui,sans-serif", motif: 'aurora', radius: 12 },
  { id: 'editorial-warm', name: 'Editorial Warm', mode: 'light', bg: '#FCF9F2', surface: '#FFFFFF', surfaceAlt: '#F3ECE1', ink: '#1C1917', muted: '#44403C', a: '#C2410C', b: '#0F766E', c: '#B45309', headingFont: 'Georgia', bodyFont: 'Segoe UI', webHeading: "'Georgia','Times New Roman',serif", webBody: "'Inter',system-ui,sans-serif", motif: 'minimal', radius: 10 },
  { id: 'pure-white-studio', name: 'Pure White Studio', mode: 'light', bg: '#FFFFFF', surface: '#F8FAFC', surfaceAlt: '#F1F5F9', ink: '#0F172A', muted: '#475569', a: '#2563EB', b: '#7C3AED', c: '#059669', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', webHeading: "'Plus Jakarta Sans','Inter',system-ui,sans-serif", webBody: "'Inter',system-ui,sans-serif", motif: 'minimal', radius: 10 }
];

const LAYOUT_LABELS = {
  title_slide: 'Hero Cover',
  section_divider: 'Section Divider',
  split_image_text: 'Split (Photo Right)',
  split_text_image: 'Split (Photo Left)',
  photo_collage_trio: '3-Photo Gallery',
  stat_hero_split: 'Hero Stat + Photo',
  full_image_quote: 'Quote Spotlight',
  kpi_spotlight: 'KPI Metrics',
  comparison_matrix: 'Comparison Table',
  timeline_roadmap: 'Timeline Roadmap',
  process_chevron_flow: 'Process Chevron Flow',
  data_chart: 'Data Chart',
  bento_grid: 'Bento Grid',
  pros_cons_duel: 'Pros vs Cons Duel',
  case_study_spotlight: 'Case Study Spotlight',
  swot_quadrant: '2×2 SWOT Matrix',
  funnel_pyramid: 'Visual Funnel / Pyramid',
  architectural_layers: 'Architecture Layers',
  bullet_points: 'Executive Brief',
  flywheel_hub: 'Hub & Spoke Flywheel',
  plotted_quadrant: 'Plotted 2×2 Matrix',
  waterfall_bridge: 'Waterfall Bridge',
  closing_cta: 'Closing Bookend'
};

export const PREMIUM_GOOGLE_FONTS_URL = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700;800&family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&family=DM+Sans:wght@400;500;700&family=Fraunces:opsz,wght@9..144,600;9..144,700&family=IBM+Plex+Sans:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&family=Outfit:wght@500;600;700;800&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Sora:wght@600;700;800&family=Source+Sans+3:wght@400;600;700&family=Space+Grotesk:wght@500;600;700&family=Syne:wght@700;800&display=swap';

export const STUDIO_FONT_PAIRINGS = [
  { id: 'editorial-serif', name: 'Editorial Serif', tagline: 'Playfair Display + Inter', webHeading: "'Playfair Display','Georgia',serif", webBody: "'Inter',system-ui,sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Georgia', pptxBody: 'Calibri', headingWeight: 800, headingTracking: '-0.025em' },
  { id: 'modern-geometric', name: 'Modern Geometric', tagline: 'Space Grotesk + Plus Jakarta', webHeading: "'Space Grotesk','Plus Jakarta Sans',sans-serif", webBody: "'Plus Jakarta Sans','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Segoe UI', pptxBody: 'Calibri', headingWeight: 700, headingTracking: '-0.03em' },
  { id: 'executive-minimal', name: 'Executive Minimal', tagline: 'Outfit + Inter', webHeading: "'Outfit','Plus Jakarta Sans',sans-serif", webBody: "'Inter',system-ui,sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Segoe UI', pptxBody: 'Segoe UI', headingWeight: 700, headingTracking: '-0.02em' },
  { id: 'swiss-precision', name: 'Swiss Precision', tagline: 'Syne + DM Sans', webHeading: "'Syne','Plus Jakarta Sans',sans-serif", webBody: "'DM Sans','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Arial Black', pptxBody: 'Arial', headingWeight: 800, headingTracking: '-0.03em' },
  { id: 'classic-academic', name: 'Classic Academic', tagline: 'Cormorant Garamond + Source Sans', webHeading: "'Cormorant Garamond','Georgia',serif", webBody: "'Source Sans 3','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Garamond', pptxBody: 'Calibri', headingWeight: 700, headingTracking: '-0.01em' },
  { id: 'fintech-mono', name: 'Fintech & Quant', tagline: 'Sora + IBM Plex Sans', webHeading: "'Sora','Plus Jakarta Sans',sans-serif", webBody: "'IBM Plex Sans','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Trebuchet MS', pptxBody: 'Segoe UI', headingWeight: 700, headingTracking: '-0.025em' },
  { id: 'warm-humanist', name: 'Warm Humanist', tagline: 'Fraunces + Plus Jakarta', webHeading: "'Fraunces','Georgia',serif", webBody: "'Plus Jakarta Sans','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Cambria', pptxBody: 'Calibri', headingWeight: 700, headingTracking: '-0.02em' },
  { id: 'bold-keynote', name: 'Bold Keynote', tagline: 'Bricolage Grotesque + Inter', webHeading: "'Bricolage Grotesque','Plus Jakarta Sans',sans-serif", webBody: "'Inter',system-ui,sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Segoe UI Semibold', pptxBody: 'Segoe UI', headingWeight: 800, headingTracking: '-0.03em' }
];

export const STUDIO_TEXTURES = [
  { id: 'silk-aurora', name: 'Silk Aurora', desc: 'Luminous multi-point radial glow & soft vignette' },
  { id: 'fine-paper', name: 'Fine Cotton Paper', desc: 'Tactile organic grain for editorial warmth' },
  { id: 'obsidian-glass', name: 'Obsidian Glass', desc: 'Diagonal specular sheen & frosted depth' },
  { id: 'blueprint-grid', name: 'Blueprint Grid', desc: 'Architectural millimeter grid + corner ticks' },
  { id: 'linen-weave', name: 'Linen Weave', desc: 'Subtle woven cross-hatch textile finish' },
  { id: 'halftone-dots', name: 'Halftone Dots', desc: 'Modernist editorial micro-dot matrix' },
  { id: 'editorial-frame', name: 'Museum Frame', desc: 'Double hairline border with registration ticks' },
  { id: 'clean-matte', name: 'Gallery Matte', desc: 'Pure uncluttered museum-grade surface' }
];

export const STUDIO_CARD_STYLES = [
  { id: 'elevated', name: 'Elevated Depth' },
  { id: 'glass', name: 'Frosted Glass' },
  { id: 'editorial', name: 'Editorial Accent' },
  { id: 'bordered', name: 'Swiss Hairline' }
];

function ensurePremiumFontsLoaded() {
  if (typeof document === 'undefined' || document.getElementById('arix-premium-fonts')) return;
  const link = document.createElement('link');
  link.id = 'arix-premium-fonts';
  link.rel = 'stylesheet';
  link.href = PREMIUM_GOOGLE_FONTS_URL;
  document.head.appendChild(link);
}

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
  s = s.replace(/\$\$([\s\S]*?)\$\$/g, '$1')
       .replace(/\\\(([\s\S]*?)\\\)/g, '$1')
       .replace(/\\\[([\s\S]*?)\\\]/g, '$1')
       .replace(/\$([^$\n]{1,120})\$/g, '$1');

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

  s = s.replace(/(\d(?:\.\d+)?)\s*[xX*]\s*10\^\{?([+-]?\d+)\}?/g, (_, coef, exp) => `${coef} × 10${toSuperscript(exp)}`);
  s = s.replace(/\^\{([^{}]{1,12})\}/g, (_, exp) => toSuperscript(exp));
  s = s.replace(/\^([+-]?\d+|[nxykmti])\b/g, (_, exp) => toSuperscript(exp));
  s = s.replace(/M_\{?(?:sun|odot|☉)\}?/gi, 'M☉');
  s = s.replace(/_\{([^{}]{1,10})\}/g, (_, sub) => toSubscript(sub));
  s = s.replace(/([A-Za-z])_(\d{1,3})/g, (_, base, sub) => `${base}${toSubscript(sub)}`);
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

function resolveFontPairing(custom, isLight) {
  if (custom?.fontPairing) {
    const exact = STUDIO_FONT_PAIRINGS.find(p => p.id === custom.fontPairing);
    if (exact) return exact;
  }
  if (custom?.headingFont === 'Georgia' || /playfair|garamond|serif/i.test(custom?.webHeading || '')) {
    return STUDIO_FONT_PAIRINGS[0];
  }
  return isLight ? STUDIO_FONT_PAIRINGS[2] : STUDIO_FONT_PAIRINGS[1];
}

function getPalette(payload) {
  const custom = payload?.metadata?.palette;
  const defaultWhite = STUDIO_THEMES.find(t => t.id === 'pure-white-studio') || STUDIO_THEMES[1];
  let merged;
  if (custom && custom.bg && (custom.isCustomBespoke || !STUDIO_THEMES.some(t => t.id === payload?.metadata?.themeId))) {
    const isLight = custom.mode === 'light' || relLuminance(custom.bg) > 0.45;
    const base = isLight ? defaultWhite : STUDIO_THEMES[0];
    merged = { ...base, ...custom, mode: isLight ? 'light' : 'dark' };
  } else {
    const found = STUDIO_THEMES.find(t => t.id === payload?.metadata?.themeId) || defaultWhite;
    merged = { ...found, ...(custom || {}) };
  }
  const bg = merged.bg || '#FFFFFF';
  const isLight = merged.mode === 'light' || relLuminance(bg) > 0.45;

  // STRICT SURFACE-BACKGROUND HARMONY GUARD:
  // Eliminates dark/black boxes on white slides and white boxes on dark slides!
  let surface = merged.surface || (isLight ? (bg.toUpperCase() === '#FFFFFF' ? '#F8FAFC' : '#FFFFFF') : '#111A2E');
  const surfLum = relLuminance(surface);
  if (isLight && surfLum < 0.85) {
    surface = bg.toUpperCase() === '#FFFFFF' ? '#F8FAFC' : '#FFFFFF';
  } else if (!isLight && surfLum > 0.22) {
    surface = '#111A2E';
  }
  let surfaceAlt = merged.surfaceAlt || (isLight ? '#F1F5F9' : '#17233D');
  const surfAltLum = relLuminance(surfaceAlt);
  if (isLight && surfAltLum < 0.78) {
    surfaceAlt = '#F1F5F9';
  } else if (!isLight && surfAltLum > 0.28) {
    surfaceAlt = '#17233D';
  }
  const ink = '#' + ensureReadableColor(merged.ink || (isLight ? '#0F172A' : '#F8FAFC'), bg, 6.5);
  const muted = '#' + ensureReadableColor(merged.muted || (isLight ? '#475569' : '#CBD5E1'), bg, 4.6);

  const fp = resolveFontPairing(merged, isLight);
  const texture = merged.texture || (merged.motif === 'grid' ? 'blueprint-grid' : merged.motif === 'editorial_rule' ? (isLight ? 'fine-paper' : 'editorial-frame') : merged.motif === 'minimal' ? 'clean-matte' : (isLight ? 'clean-matte' : 'silk-aurora'));
  const cardStyle = merged.cardStyle || (isLight ? 'editorial' : (texture === 'obsidian-glass' ? 'glass' : 'elevated'));
  return {
    ...merged,
    bg,
    surface,
    surfaceAlt,
    ink,
    muted,
    mode: isLight ? 'light' : 'dark',
    fontPairing: fp.id,
    fontPairingName: fp.name,
    headingFont: merged.headingFont || fp.pptxHeading,
    bodyFont: merged.bodyFont || fp.pptxBody,
    webHeading: merged.webHeading || fp.webHeading,
    webBody: merged.webBody || fp.webBody,
    webMono: merged.webMono || fp.webMono,
    headingWeight: merged.headingWeight || fp.headingWeight || 800,
    headingTracking: merged.headingTracking || fp.headingTracking || '-0.025em',
    texture,
    cardStyle,
    transition: merged.transition || 'fade',
    motif: merged.motif || 'aurora',
    radius: Number(merged.radius) || (isLight ? 8 : 12)
  };
}

function notify(msg) {
  if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
    window.showToast(msg);
  }
}

function injectStudioStyles() {
  ensurePremiumFontsLoaded();
  if (typeof document === 'undefined' || document.getElementById('arix-ppt-studio-css')) return;
  const st = document.createElement('style');
  st.id = 'arix-ppt-studio-css';
  st.textContent = `
    .axppt-root { display:flex; flex-direction:column; height:100%; background:radial-gradient(circle at top right, #10192d 0%, #070b14 55%); color:#f8fafc; font-family:'Inter',system-ui,-apple-system,sans-serif; }
    .axppt-topbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:10px 16px; background:rgba(7,11,20,0.88); backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px); border-bottom:1px solid rgba(148,163,184,0.16); position:sticky; top:0; z-index:30; }
    .axppt-btn { display:inline-flex; align-items:center; gap:6px; padding:6px 11px; border-radius:9px; font-size:12px; font-weight:600; border:1px solid rgba(148,163,184,0.22); background:rgba(22,32,51,0.85); color:#f1f5f9; cursor:pointer; transition:all .16s ease; }
    .axppt-btn:hover { background:#24334f; border-color:rgba(148,163,184,0.4); transform:translateY(-0.5px); }
    .axppt-btn:active { transform:translateY(0); }
    .axppt-btn:disabled { opacity:0.4; cursor:not-allowed; transform:none; }
    .axppt-btn-primary { background:linear-gradient(135deg,#f59e0b,#fbbf24); color:#090d16; border-color:#fbbf24; font-weight:800; box-shadow:0 4px 16px rgba(245,158,11,0.25); }
    .axppt-btn-primary:hover { filter:brightness(1.07); box-shadow:0 6px 20px rgba(245,158,11,0.38); }
    .axppt-btn-accent { background:linear-gradient(135deg,#38bdf8,#818cf8); color:#080d1a; border-color:#38bdf8; font-weight:800; box-shadow:0 4px 16px rgba(56,189,248,0.2); }
    .axppt-btn-accent:hover { filter:brightness(1.07); }
    .axppt-score-pill { display:inline-flex; align-items:center; gap:5px; padding:5px 10px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer; transition:all .16s; border:1px solid rgba(52,211,153,0.4); background:rgba(16,185,129,0.14); color:#34d399; }
    .axppt-score-pill:hover { background:rgba(16,185,129,0.24); transform:translateY(-0.5px); }
    .axppt-score-pill.warn { border-color:rgba(251,191,36,0.45); background:rgba(245,158,11,0.14); color:#fbbf24; }
    .axppt-body { display:flex; flex:1; min-height:0; overflow:hidden; }
    .axppt-rail { width:228px; flex-shrink:0; overflow-y:auto; padding:12px 10px; background:rgba(7,11,20,0.92); border-right:1px solid rgba(148,163,184,0.14); display:flex; flex-direction:column; gap:9px; }
    .axppt-thumb { border-radius:11px; padding:5px; border:2px solid transparent; background:rgba(17,26,46,0.8); cursor:grab; transition:all .16s ease; position:relative; }
    .axppt-thumb:hover { border-color:rgba(148,163,184,0.35); background:#16223b; }
    .axppt-thumb.active { border-color:#38bdf8; box-shadow:0 0 0 2px rgba(56,189,248,0.22), 0 8px 20px rgba(0,0,0,0.35); background:#172542; }
    .axppt-thumb.drag-over { border-top:3px solid #fbbf24; }
    .axppt-thumb-mini { aspect-ratio:16/9; border-radius:7px; overflow:hidden; padding:7px; display:flex; flex-direction:column; justify-content:space-between; font-size:9px; line-height:1.22; position:relative; }
    .axppt-main { flex:1; overflow-y:auto; padding:18px 24px 36px; display:flex; flex-direction:column; align-items:center; gap:12px; background:transparent; }
    .axppt-stage-wrap { width:100%; max-width:1010px; }
    .axppt-stage { width:100%; aspect-ratio:16/9; border-radius:16px; overflow:hidden; position:relative; box-shadow:0 30px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.1); display:flex; flex-direction:column; animation:axpptFadeIn .22s ease; }
    @keyframes axpptFadeIn { from { opacity:0.65; transform:translateY(3px); } to { opacity:1; transform:translateY(0); } }
    .axppt-stage [contenteditable="true"]:focus { outline:2px dashed #38bdf8; outline-offset:3px; border-radius:4px; }
    .axppt-toolbar { width:100%; max-width:1010px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding:9px 13px; background:rgba(17,26,46,0.85); backdrop-filter:blur(10px); border-radius:12px; border:1px solid rgba(148,163,184,0.18); }
    .axppt-ai-bar { width:100%; max-width:1010px; display:flex; align-items:center; gap:8px; padding:8px 12px; background:linear-gradient(90deg, rgba(14,23,41,0.95), rgba(20,30,54,0.92)); border-radius:12px; border:1px solid rgba(56,189,248,0.28); box-shadow:0 6px 20px rgba(0,0,0,0.22); }
    .axppt-ai-bar input { flex:1; background:rgba(8,13,26,0.9); color:#f8fafc; border:1px solid rgba(148,163,184,0.25); border-radius:8px; padding:8px 12px; font-size:12.5px; outline:none; transition:border-color .15s; }
    .axppt-ai-bar input:focus { border-color:#38bdf8; }
    .axppt-notes { width:100%; max-width:1010px; background:rgba(17,26,46,0.85); border:1px solid rgba(148,163,184,0.18); border-radius:12px; padding:12px 14px; }
    .axppt-notes textarea { width:100%; background:#080d1a; color:#e2e8f0; border:1px solid rgba(148,163,184,0.22); border-radius:8px; padding:8px 10px; font-size:12.5px; resize:vertical; min-height:58px; line-height:1.5; }
    .axppt-drawer { position:fixed; inset:0; background:rgba(2,6,23,0.8); backdrop-filter:blur(6px); z-index:9999; display:flex; align-items:center; justify-content:center; padding:20px; }
    .axppt-drawer-card { width:100%; max-width:800px; max-height:88vh; overflow-y:auto; background:linear-gradient(180deg,#0d1527,#080d1a); color:#f8fafc; border:1px solid rgba(148,163,184,0.24); border-radius:18px; padding:20px; box-shadow:0 32px 90px rgba(0,0,0,0.75); }
    .axppt-chip-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(168px,1fr)); gap:9px; margin-top:8px; }
    .axppt-choice-card { padding:10px 11px; border-radius:11px; border:1.5px solid rgba(148,163,184,0.2); background:rgba(22,32,51,0.75); cursor:pointer; transition:all .15s; text-align:left; color:#f8fafc; }
    .axppt-choice-card:hover { border-color:rgba(56,189,248,0.55); background:#1b2944; }
    .axppt-choice-card.selected { border-color:#38bdf8; background:rgba(56,189,248,0.14); box-shadow:0 0 0 1px rgba(56,189,248,0.35); }
    .axppt-img-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:12px; margin-top:12px; }
    .axppt-img-item { border-radius:10px; overflow:hidden; border:2px solid transparent; background:#162033; cursor:pointer; transition:all .15s; }
    .axppt-img-item:hover { border-color:#38bdf8; transform:translateY(-2px); }
    .axppt-img-item img { width:100%; aspect-ratio:16/9; object-fit:cover; display:block; }
    .axppt-present { position:fixed; inset:0; background:#020617; z-index:10000; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:18px; }
    .axppt-progress { width:100%; max-width:1010px; background:rgba(17,26,46,0.92); border-radius:10px; padding:10px 14px; font-size:12px; color:#38bdf8; border:1px solid rgba(56,189,248,0.35); display:none; }
    @media (max-width: 820px) { .axppt-body { flex-direction:column; } .axppt-rail { width:100%; flex-direction:row; overflow-x:auto; border-right:none; border-bottom:1px solid rgba(148,163,184,0.15); } .axppt-thumb { min-width:155px; } }
  `;
  document.head.appendChild(st);
}

// ============================================================================
// AMBIENT BESPOKE MOTIF LAYER (SUBTLE, ZERO FAKE CLIPART)
// ============================================================================
function renderMotifLayer(palette) {
  const tex = palette.texture || palette.motif || 'silk-aurora';
  const a = palette.a || '#38BDF8';
  const b = palette.b || '#A78BFA';
  const isLight = palette.mode === 'light';
  const grainSvg = encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='${isLight ? '0.045' : '0.055'}'/></svg>`);

  if (tex === 'clean-matte' || tex === 'minimal') return '';
  if (tex === 'fine-paper') {
    return `<div style="position:absolute;inset:0;background-image:url(\"data:image/svg+xml,${grainSvg}\"),radial-gradient(circle at 88% 12%,${a}0E,transparent 45%);pointer-events:none;z-index:0;"></div>`;
  }
  if (tex === 'blueprint-grid' || tex === 'grid') {
    const lineCol = isLight ? 'rgba(15,23,42,0.05)' : 'rgba(248,250,252,0.05)';
    const subCol = isLight ? 'rgba(15,23,42,0.025)' : 'rgba(248,250,252,0.025)';
    return `<div style="position:absolute;inset:0;background-image:linear-gradient(${lineCol} 1px,transparent 1px),linear-gradient(90deg,${lineCol} 1px,transparent 1px),linear-gradient(${subCol} 1px,transparent 1px),linear-gradient(90deg,${subCol} 1px,transparent 1px);background-size:64px 64px,64px 64px,16px 16px,16px 16px;pointer-events:none;z-index:0;"></div>
      <div style="position:absolute;top:14px;left:14px;width:16px;height:16px;border-top:2px solid ${a}88;border-left:2px solid ${a}88;pointer-events:none;z-index:0;"></div>
      <div style="position:absolute;bottom:14px;right:14px;width:16px;height:16px;border-bottom:2px solid ${b}88;border-right:2px solid ${b}88;pointer-events:none;z-index:0;"></div>`;
  }
  if (tex === 'linen-weave') {
    const weave = isLight ? 'rgba(15,23,42,0.032)' : 'rgba(248,250,252,0.036)';
    return `<div style="position:absolute;inset:0;background-image:repeating-linear-gradient(45deg,${weave} 0,${weave} 1px,transparent 1px,transparent 7px),repeating-linear-gradient(-45deg,${weave} 0,${weave} 1px,transparent 1px,transparent 7px),radial-gradient(circle at 92% 8%,${a}12,transparent 42%);pointer-events:none;z-index:0;"></div>`;
  }
  if (tex === 'halftone-dots') {
    const dot = isLight ? 'rgba(15,23,42,0.075)' : 'rgba(248,250,252,0.075)';
    return `<div style="position:absolute;inset:0;background-image:radial-gradient(${dot} 1px,transparent 1px);background-size:18px 18px;pointer-events:none;z-index:0;"></div>
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 85% 15%,${a}16,transparent 44%);pointer-events:none;z-index:0;"></div>`;
  }
  if (tex === 'obsidian-glass') {
    return `<div style="position:absolute;inset:0;background:linear-gradient(135deg,rgba(255,255,255,${isLight ? '0.28' : '0.05'}) 0%,transparent 38%,transparent 62%,${a}14 100%),radial-gradient(circle at 86% 14%,${a}22,transparent 42%),radial-gradient(circle at 12% 88%,${b}1B,transparent 44%);pointer-events:none;z-index:0;"></div>
      <div style="position:absolute;inset:0;background-image:url(\"data:image/svg+xml,${grainSvg}\");pointer-events:none;z-index:0;"></div>`;
  }
  if (tex === 'editorial-frame' || tex === 'editorial_rule') {
    const borderCol = isLight ? 'rgba(15,23,42,0.11)' : 'rgba(248,250,252,0.11)';
    return `<div style="position:absolute;inset:12px;border:1px solid ${borderCol};border-radius:10px;pointer-events:none;z-index:0;"></div>
      <div style="position:absolute;inset:16px;border:1px solid ${isLight ? 'rgba(15,23,42,0.045)' : 'rgba(248,250,252,0.045)'};border-radius:7px;pointer-events:none;z-index:0;"></div>
      <div style="position:absolute;inset:0;background-image:url(\"data:image/svg+xml,${grainSvg}\");pointer-events:none;z-index:0;"></div>`;
  }
  return `<div style="position:absolute;inset:0;background:radial-gradient(circle at 90% 10%,${a}1E,transparent 44%),radial-gradient(circle at 8% 92%,${b}1A,transparent 44%),radial-gradient(circle at 50% 50%,transparent 55%,rgba(0,0,0,${isLight ? '0.03' : '0.22'}) 100%);pointer-events:none;z-index:0;"></div>
    <div style="position:absolute;inset:0;background-image:url(\"data:image/svg+xml,${grainSvg}\");pointer-events:none;z-index:0;"></div>`;
}

// ============================================================================
// SMART CONTENT-PRESERVING LAYOUT MORPH + DECK QUALITY AUDIT + SANITIZER
// ============================================================================
// ============================================================================
// REAL FONT-METRIC MEASUREMENT, DOM-TO-PPTX GEOMETRY SOLVER & PIXEL SCRIMS
// ============================================================================
export function measureTextMetrics(text, fontPx = 14, fontFamily = 'Inter, sans-serif', fontWeight = 500, maxWidthPx = 420) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { lines: 0, widthPx: 0, heightPx: 0 };
  let ctx = null;
  if (typeof document !== 'undefined') {
    try {
      const cv = document.createElement('canvas');
      ctx = cv.getContext('2d');
      if (ctx) ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;
    } catch {}
  }
  const measure = (s) => ctx ? ctx.measureText(s).width : s.length * fontPx * 0.56;
  let lines = 1;
  let cur = '';
  let maxLineW = 0;
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    const tw = measure(test);
    if (tw > maxWidthPx && cur) {
      maxLineW = Math.max(maxLineW, measure(cur));
      lines++;
      cur = w;
    } else {
      cur = test;
      maxLineW = Math.max(maxLineW, tw);
    }
  }
  return { lines, widthPx: Math.round(maxLineW), heightPx: Math.round(lines * fontPx * 1.38) };
}

export function extractDomGeometryToInches(stageEl) {
  if (!stageEl || typeof stageEl.getBoundingClientRect !== 'function') return [];
  const root = stageEl.getBoundingClientRect();
  if (!root.width || !root.height) return [];
  const W_IN = 13.333;
  const H_IN = 7.5;
  const boxes = [];
  stageEl.querySelectorAll('[data-field], [data-geom-box]').forEach(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const overflowY = el.scrollHeight > el.clientHeight + 4;
    boxes.push({
      field: el.getAttribute('data-field') || el.getAttribute('data-geom-box') || 'box',
      x: Number((((r.left - root.left) / root.width) * W_IN).toFixed(3)),
      y: Number((((r.top - root.top) / root.height) * H_IN).toFixed(3)),
      w: Number(((r.width / root.width) * W_IN).toFixed(3)),
      h: Number(((r.height / root.height) * H_IN).toFixed(3)),
      overflowY
    });
  });
  return boxes;
}

export function detectDomOverflowDefects(stageEl) {
  const boxes = extractDomGeometryToInches(stageEl);
  return boxes
    .filter(b => b.overflowY)
    .map(b => `Text overflow detected in ${b.field} (${b.w}"x${b.h}") — condense copy to fit cleanly.`);
}

export function applyAdaptivePhotoScrims(container) {
  if (typeof document === 'undefined' || !container) return;
  container.querySelectorAll('img[data-scrim-target]').forEach(img => {
    const scrimId = img.getAttribute('data-scrim-target');
    const scrimEl = scrimId ? container.querySelector(`#${scrimId}`) : null;
    if (!scrimEl) return;
    const sample = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = 48;
        cv.height = 27;
        const ctx = cv.getContext('2d');
        ctx.drawImage(img, 0, 0, 48, 27);
        // Sample central text bounding box
        const pixels = ctx.getImageData(6, 6, 36, 15).data;
        let lumSum = 0;
        const n = pixels.length / 4;
        for (let i = 0; i < pixels.length; i += 4) {
          lumSum += (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
        }
        const meanLum = n ? lumSum / n : 0.5;
        const topAlpha = Math.max(0.46, Math.min(0.84, 0.42 + meanLum * 0.48)).toFixed(2);
        const botAlpha = Math.max(0.62, Math.min(0.90, 0.58 + meanLum * 0.36)).toFixed(2);
        scrimEl.style.background = `linear-gradient(180deg, rgba(10,15,30,${topAlpha}) 0%, rgba(10,15,30,${botAlpha}) 100%)`;
      } catch {
        // Cross-origin image: retain safe default WCAG scrim
      }
    };
    if (img.complete && img.naturalWidth) sample();
    else img.addEventListener('load', sample, { once: true });
  });
}

function wrapChartLabelLines(raw, maxCharsPerLine = 14) {
  const s = formatMathForDisplay(raw);
  if (s.length <= maxCharsPerLine) return s;
  const words = s.split(/\s+/);
  if (words.length <= 1) return s.slice(0, maxCharsPerLine + 2);
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if ((line1 + ' ' + w).trim().length <= maxCharsPerLine) {
      line1 = (line1 + ' ' + w).trim();
    } else {
      line2 = (line2 + ' ' + w).trim();
    }
  }
  if (!line2) return line1;
  if (line2.length > maxCharsPerLine + 3) line2 = line2.slice(0, maxCharsPerLine + 2).trim() + '…';
  return [line1, line2];
}

export function smartMorphSlideData(slide, nextLayout) {
  if (!slide || !nextLayout) return slide;
  const s = slide;
  const pool = [];
  if (Array.isArray(s.bullets)) pool.push(...s.bullets.filter(Boolean));
  if (Array.isArray(s.metrics)) pool.push(...s.metrics.map(m => `${m.label || 'Metric'}: ${m.value || ''} ${m.note || ''}`.trim()));
  if (Array.isArray(s.columns)) pool.push(...s.columns.map(c => `${c.heading || ''}: ${c.body || (c.points || []).join('; ')}`.trim()));
  if (Array.isArray(s.timeline)) pool.push(...s.timeline.map(t => `${t.title || t.step || ''}: ${t.detail || ''}`.trim()));
  if (s.prosCons) pool.push(...(s.prosCons.leftItems || []), ...(s.prosCons.rightItems || []));
  const cleanPool = pool.map(x => String(x || '').trim()).filter(Boolean);
  const seed = cleanPool.length ? cleanPool : [s.subtitle || s.title || 'Key strategic insight', 'Operational execution milestone', 'Measurable impact & adoption', 'Long-term scalability outlook'];

  if (nextLayout === 'kpi_spotlight' && (!Array.isArray(s.metrics) || !s.metrics.length)) {
    s.metrics = seed.slice(0, 4).map((txt, idx) => ({
      label: `INDICATOR 0${idx + 1}`,
      value: (txt.match(/[$€£₹]?\d[\d.,]*[%xX+]?/) || [`${(idx + 1) * 24}%`])[0],
      delta: idx % 2 === 0 ? '+14% YoY' : 'Target Met',
      note: txt.slice(0, 90)
    }));
  } else if (nextLayout === 'bento_grid' && (!Array.isArray(s.columns) || !s.columns.length)) {
    s.columns = seed.slice(0, 4).map((txt, idx) => ({
      tag: `PILLAR 0${idx + 1}`,
      heading: txt.split(':')[0].slice(0, 36) || `Dimension ${idx + 1}`,
      body: txt.slice(0, 120),
      points: []
    }));
  } else if ((nextLayout === 'timeline_roadmap' || nextLayout === 'process_chevron_flow') && (!Array.isArray(s.timeline) || !s.timeline.length)) {
    s.timeline = seed.slice(0, 4).map((txt, idx) => ({
      step: `PHASE 0${idx + 1}`,
      title: txt.split(':')[0].slice(0, 34) || `Stage ${idx + 1}`,
      detail: txt.slice(0, 110)
    }));
  } else if (nextLayout === 'pros_cons_duel' && !s.prosCons) {
    const mid = Math.max(1, Math.ceil(seed.length / 2));
    s.prosCons = {
      leftTitle: 'Key Strengths & Upside',
      rightTitle: 'Risks & Trade-Offs',
      leftItems: seed.slice(0, mid),
      rightItems: seed.slice(mid).length ? seed.slice(mid) : ['Execution complexity & resource pacing', 'Dependency alignment across teams']
    };
  } else if (nextLayout === 'swot_quadrant' && (!Array.isArray(s.quadrants) || s.quadrants.length < 4)) {
    const tags = ['STRENGTHS', 'WEAKNESSES', 'OPPORTUNITIES', 'THREATS'];
    s.quadrants = tags.map((tag, idx) => ({
      tag,
      heading: tag.charAt(0) + tag.slice(1).toLowerCase(),
      points: [seed[idx % seed.length], seed[(idx + 1) % seed.length]].filter(Boolean)
    }));
  } else if (nextLayout === 'funnel_pyramid' && (!Array.isArray(s.funnel) || !s.funnel.length)) {
    s.funnel = seed.slice(0, 4).map((txt, idx) => ({
      stage: `Tier ${idx + 1}`,
      metric: `${100 - idx * 22}%`,
      detail: txt.slice(0, 100)
    }));
  } else if (nextLayout === 'architectural_layers' && (!Array.isArray(s.layers) || !s.layers.length)) {
    s.layers = seed.slice(0, 3).map((txt, idx) => ({
      tier: `LAYER 0${idx + 1}`,
      title: txt.split(':')[0].slice(0, 36) || `System Layer ${idx + 1}`,
      components: ['Core Engine', 'Governance', 'Telemetry'],
      detail: txt.slice(0, 110)
    }));
  } else if (nextLayout === 'stat_hero_split' && !s.heroStat) {
    s.heroStat = {
      value: (seed[0].match(/[$€£₹]?\d[\d.,]*[%xX+]?/) || ['3.4×'])[0],
      label: s.kicker || 'HEADLINE IMPACT',
      delta: '+22% Momentum',
      context: seed[0].slice(0, 130)
    };
  } else if (nextLayout === 'case_study_spotlight' && !s.caseStudy) {
    s.caseStudy = {
      entity: s.title || 'Featured Case Study',
      challenge: seed[0] || 'Scaling high-signal workflows reliably',
      strategy: seed[1] || 'Targeted architectural modernization',
      result: seed[2] || 'Measurable efficiency & quality gains',
      impactMetric: '2.8× ROI'
    };
  } else if (nextLayout === 'comparison_matrix' && (!s.table || !Array.isArray(s.table.rows))) {
    s.table = {
      headers: ['Dimension', 'Current Baseline', 'Target State'],
      rows: seed.slice(0, 4).map((txt, i) => [`Factor ${i + 1}`, 'Manual / Fragmented', txt.slice(0, 60)])
    };
  } else if (nextLayout === 'data_chart' && (!s.chart || !Array.isArray(s.chart.values))) {
    s.chart = {
      type: 'bar',
      seriesName: s.kicker || 'Index',
      unit: '',
      labels: ['Q1', 'Q2', 'Q3', 'Q4'],
      values: [42, 58, 74, 91]
    };
  } else if (nextLayout === 'flywheel_hub' && !s.flywheel) {
    s.flywheel = {
      core: (s.kicker || s.title || 'Core Engine').slice(0, 28),
      nodes: seed.slice(0, 5).map((txt, i) => ({ label: txt.split(':')[0].slice(0, 28) || `Driver ${i + 1}`, detail: txt.slice(0, 85) }))
    };
  } else if (nextLayout === 'plotted_quadrant' && !s.plottedQuadrant) {
    s.plottedQuadrant = {
      xAxisLabel: 'Execution Velocity →',
      yAxisLabel: 'Strategic Impact →',
      quadrantLabels: ['High Potential', 'Leaders', 'Foundational', 'Scalers'],
      points: seed.slice(0, 5).map((txt, i) => ({
        label: txt.split(':')[0].slice(0, 20) || `Item ${i + 1}`,
        x: Math.min(86, 22 + i * 16),
        y: Math.min(86, 30 + ((i * 23) % 58)),
        highlight: i === 0
      }))
    };
  } else if (nextLayout === 'waterfall_bridge' && !s.waterfall) {
    s.waterfall = {
      unit: 'M',
      source: 'Illustrative Model',
      steps: [
        { label: 'Baseline', value: 100, isTotal: true },
        { label: 'Growth', value: 36, isTotal: false },
        { label: 'Efficiency', value: 18, isTotal: false },
        { label: 'Headwinds', value: -14, isTotal: false },
        { label: 'Net Total', value: 140, isTotal: true }
      ]
    };
  } else if (nextLayout === 'full_image_quote' && !s.quote) {
    s.quote = seed[0];
    s.quoteAuthor = s.kicker || 'Executive Synthesis';
  } else if (!Array.isArray(s.bullets) || !s.bullets.length) {
    s.bullets = seed.slice(0, 4);
  }
  s.layout = nextLayout;
  return s;
}

export function estimateTalkMinutes(payload) {
  const slides = Array.isArray(payload?.slides) ? payload.slides : [];
  let words = 0;
  for (const s of slides) {
    const notes = String(s.speakerNotes || '').trim();
    if (notes) words += notes.split(/\s+/).length;
    else words += 35 + (Array.isArray(s.bullets) ? s.bullets.length * 14 : 20);
  }
  return Math.max(1, Math.round(words / 135));
}

export function computeDeckQualityAudit(payload) {
  const slides = Array.isArray(payload?.slides) ? payload.slides : [];
  const palette = getPalette(payload);
  if (!slides.length) return { score: 0, talkMinutes: 1, metrics: [], issues: ['Deck has no slides'] };

  const uniqueLayouts = new Set(slides.map(s => s.layout)).size;
  let consecutiveRepeats = 0;
  for (let i = 1; i < slides.length; i++) {
    if (slides[i].layout === slides[i - 1].layout) consecutiveRepeats++;
  }
  const diversityScore = Math.max(40, Math.min(100, Math.round((uniqueLayouts / Math.min(slides.length, 8)) * 100) - consecutiveRepeats * 12));

  const cr = contrastRatio(hexNoHash(palette.ink, 'F8FAFC'), hexNoHash(palette.bg, '080D1A'));
  const contrastScore = cr >= 7 ? 100 : cr >= 4.5 ? 88 : 60;

  const photoSlides = slides.filter(s => s.imageUrl || (Array.isArray(s.secondaryImages) && s.secondaryImages.length)).length;
  const mediaScore = Math.min(100, Math.round((photoSlides / Math.max(1, Math.ceil(slides.length * 0.4))) * 100));

  let verboseCount = 0;
  let notesCount = 0;
  const issues = [];
  slides.forEach((s, i) => {
    const bWords = (s.bullets || []).join(' ').split(/\s+/).filter(Boolean).length;
    if (bWords > 85) { verboseCount++; issues.push(`Slide ${i + 1}: dense bullets (${bWords} words) — tighten for scannability.`); }
    if (String(s.speakerNotes || '').trim().length >= 18) notesCount++;
    else issues.push(`Slide ${i + 1}: missing presenter speaker notes.`);
  });
  if (consecutiveRepeats > 0) issues.unshift(`${consecutiveRepeats} consecutive duplicate layout(s) detected.`);

  const scannabilityScore = Math.max(55, 100 - verboseCount * 15);
  const notesScore = Math.round((notesCount / slides.length) * 100);
  const total = Math.round(diversityScore * 0.25 + contrastScore * 0.25 + mediaScore * 0.15 + scannabilityScore * 0.2 + notesScore * 0.15);

  return {
    score: Math.max(0, Math.min(100, total)),
    talkMinutes: estimateTalkMinutes(payload),
    metrics: [
      { label: 'Visual Diversity', score: diversityScore, detail: `${uniqueLayouts} unique archetypes` },
      { label: 'WCAG Contrast', score: contrastScore, detail: `${cr.toFixed(1)}:1 ratio` },
      { label: 'Media Richness', score: mediaScore, detail: `${photoSlides} photo-backed slides` },
      { label: 'Scannability', score: scannabilityScore, detail: verboseCount ? `${verboseCount} dense slide(s)` : 'Crisp executive density' },
      { label: 'Speaker Readiness', score: notesScore, detail: `${notesCount}/${slides.length} slides with notes` }
    ],
    issues
  };
}

export function autoPolishDeck(payload) {
  if (!payload || !Array.isArray(payload.slides)) return 0;
  let fixes = 0;
  const altPool = ['bento_grid', 'kpi_spotlight', 'timeline_roadmap', 'pros_cons_duel', 'split_image_text', 'process_chevron_flow'];
  payload.slides.forEach((s, i) => {
    if (i > 0 && s.layout === payload.slides[i - 1].layout && s.layout !== 'title_slide' && s.layout !== 'closing_cta') {
      const pick = altPool.find(l => l !== payload.slides[i - 1].layout && l !== payload.slides[i + 1]?.layout) || 'bento_grid';
      smartMorphSlideData(s, pick);
      fixes++;
    }
    if (Array.isArray(s.bullets)) {
      s.bullets = s.bullets.slice(0, 5).map(b => {
        const clean = String(b || '').trim();
        if (clean.length > 135) { fixes++; return clean.slice(0, 128).trim() + '...'; }
        return clean;
      }).filter(Boolean);
    }
    if (!String(s.speakerNotes || '').trim()) {
      s.speakerNotes = `Walk the audience through "${s.title || 'this slide'}", emphasizing the core takeaway and bridging naturally into the next section.`;
      fixes++;
    }
  });
  return fixes;
}

export function sanitizeDeckForExport(payload) {
  const clone = JSON.parse(JSON.stringify(payload || { metadata: { title: 'Presentation' }, slides: [] }));
  clone.metadata = clone.metadata || { title: 'Presentation' };
  clone.slides = Array.isArray(clone.slides) && clone.slides.length
    ? clone.slides
    : [{ slideNumber: 1, layout: 'title_slide', title: clone.metadata.title || 'Presentation', subtitle: '' }];
  clone.slides.forEach((s, idx) => {
    s.slideNumber = idx + 1;
    s.title = String(s.title || `Slide ${idx + 1}`).slice(0, 140);
    s.subtitle = String(s.subtitle || '').slice(0, 220);
    s.kicker = String(s.kicker || '').slice(0, 52);
    if (s.chart && Array.isArray(s.chart.values)) {
      s.chart.values = s.chart.values.map(v => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
      });
    }
  });
  return clone;
}

// ============================================================================
// 16:9 SLIDE RENDERER — ALL 20 BESPOKE VISUAL ARCHETYPES
// ============================================================================
function renderSlideStageHTML(slide, palette, totalSlides, editable = true) {
  const ce = editable ? 'contenteditable="true"' : '';
  const isLight = palette.mode !== 'dark';
  const bg = palette.bg || (isLight ? '#FFFFFF' : '#080D1A');
  const surface = palette.surface || (isLight ? '#F8FAFC' : '#111A2E');
  const surfaceAlt = palette.surfaceAlt || (isLight ? '#F1F5F9' : '#17233D');
  const ink = '#' + ensureReadableColor(palette.ink || (isLight ? '#0F172A' : '#F8FAFC'), bg, 6.0);
  const muted = '#' + ensureReadableColor(palette.muted || (isLight ? '#475569' : '#CBD5E1'), bg, 4.6);
  const surfInk = '#' + ensureReadableColor(palette.ink || (isLight ? '#0F172A' : '#F8FAFC'), surface, 6.0);
  const surfMuted = '#' + ensureReadableColor(palette.muted || (isLight ? '#475569' : '#CBD5E1'), surface, 4.4);
  const a = palette.a || (isLight ? '#2563EB' : '#38BDF8');
  const b = palette.b || (isLight ? '#7C3AED' : '#A78BFA');
  const c = palette.c || (isLight ? '#059669' : '#34D399');
  const cardBorder = isLight ? 'rgba(15,23,42,0.10)' : 'rgba(248,250,252,0.11)';
  const cardShadow = isLight ? '0 1px 3px rgba(15,23,42,0.05), 0 8px 24px rgba(15,23,42,0.04)' : '0 4px 20px rgba(0,0,0,0.28)';
  const radius = Math.max(6, Math.min(18, Number(palette.radius) || 10));
  const headFont = palette.webHeading || "'Plus Jakarta Sans','Inter',system-ui,sans-serif";
  const bodyFont = palette.webBody || "'Inter',system-ui,sans-serif";
  const headWeight = Number(palette.headingWeight) || 700;
  const headTrack = palette.headingTracking || '-0.025em';
  const safeImg = slide.imageUrl ? esc(slide.imageUrl) : '';
  const fallbackPool = (Array.isArray(slide.imageCandidates) ? slide.imageCandidates.map(x => x?.url).filter(u => u && u !== slide.imageUrl).slice(0, 4) : []);
  const imgOnError = fallbackPool.length
    ? `const fb=(this.dataset.fb||'').split('|').filter(Boolean);if(fb.length){const nxt=fb.shift();this.dataset.fb=fb.join('|');this.src=nxt;}else{this.style.display='none';}`
    : `this.style.display='none'`;
  const imgFbAttr = fallbackPool.length ? ` data-fb="${esc(fallbackPool.join('|'))}"` : '';
  const layout = slide.layout || 'split_image_text';
  const motifLayer = renderMotifLayer(palette);

  const isDarkFullBleed = !isLight && Boolean(safeImg) && ['title_slide', 'section_divider', 'full_image_quote', 'closing_cta'].includes(layout);
  const provText = slide.dataProvenanceLabel ? esc(slide.dataProvenanceLabel) : '';
  const wmBadgeBg = isDarkFullBleed ? 'rgba(8,13,26,0.58)' : (isLight ? 'rgba(241,245,249,0.92)' : 'rgba(17,26,46,0.78)');
  const wmBadgeBorder = isDarkFullBleed ? 'rgba(255,255,255,0.22)' : (isLight ? 'rgba(148,163,184,0.42)' : 'rgba(148,163,184,0.28)');
  const wmBadgeText = isDarkFullBleed ? '#E2E8F0' : (isLight ? '#475569' : '#CBD5E1');
  const arixWatermarkLayer = `
    <div aria-hidden="true" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;user-select:none;-webkit-user-select:none;z-index:1;overflow:hidden;">
      <span style="font-family:${headFont};font-size:clamp(46px,6vw,78px);font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:${isLight ? 'rgba(15,23,42,0.032)' : 'rgba(248,250,252,0.035)'};transform:rotate(-15deg);white-space:nowrap;">ArixAI</span>
    </div>`;
  const footer = `
    ${arixWatermarkLayer}
    <div style="position:absolute;bottom:10px;left:28px;right:28px;display:flex;justify-content:space-between;align-items:center;font-size:9.5px;color:${isDarkFullBleed ? 'rgba(248,250,252,0.78)' : muted};pointer-events:none;user-select:none;-webkit-user-select:none;z-index:8;font-family:${bodyFont};">
      <div style="display:inline-flex;align-items:center;gap:8px;">
        <span style="display:inline-flex;align-items:center;gap:5px;padding:2.5px 9px;border-radius:999px;background:${wmBadgeBg};border:1px solid ${wmBadgeBorder};color:${wmBadgeText};font-size:9px;font-weight:700;letter-spacing:.04em;">
          <span style="color:${a};font-size:9px;">◆</span><span>ArixAI</span><span style="opacity:0.65;font-weight:500;">• Studio</span>
        </span>
        ${provText ? `<span style="opacity:0.76;">${provText}</span>` : ''}
      </div>
      <span style="font-weight:700;letter-spacing:.06em;opacity:0.82;">${String(slide.slideNumber || 1).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}</span>
    </div>`;

  const topAccent = `<div style="position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,${a},${b});z-index:7;"></div>`;

  const headerHtml = `
    <div style="margin-bottom:15px;position:relative;z-index:2;">
      ${slide.kicker ? `<div style="font-size:10px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${a};margin-bottom:5px;">${escMath(slide.kicker)}</div>` : ''}
      <h2 data-field="title" ${ce} style="font-family:${headFont};font-size:clamp(20px,2.25vw,28px);font-weight:${headWeight};letter-spacing:${headTrack};line-height:1.15;margin:0;color:${ink};">${escMath(slide.title)}</h2>
      ${slide.subtitle ? `<p data-field="subtitle" ${ce} style="font-size:13px;color:${muted};margin:5px 0 0;line-height:1.42;max-width:90%;">${escMath(slide.subtitle)}</p>` : ''}
    </div>`;

  // 1. HERO COVER / SECTION DIVIDER / CLOSING
  if (layout === 'title_slide' || layout === 'section_divider' || layout === 'closing_cta') {
    if (isLight && safeImg) {
      // Crisp White Editorial Split Hero — ZERO dark/black boxes on white slides!
      const bulletsHtml = (layout === 'closing_cta' && Array.isArray(slide.bullets) && slide.bullets.length)
        ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;">
            ${slide.bullets.slice(0, 4).map((bl, idx) => `<div data-field="bullet" data-idx="${idx}" ${ce} style="background:${surface};border:1px solid ${cardBorder};border-left:3px solid ${idx % 2 === 0 ? a : b};padding:6px 13px;border-radius:8px;font-size:11.5px;font-weight:600;color:${surfInk};">${escMath(bl)}</div>`).join('')}
          </div>`
        : '';
      return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};display:flex;font-family:${bodyFont};">
        ${motifLayer}${topAccent}
        <div style="position:absolute;left:0;top:3px;bottom:0;width:6px;background:linear-gradient(180deg,${a},${b});z-index:4;"></div>
        <div style="flex:1.12;min-width:0;padding:42px 36px 46px 46px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;text-align:left;position:relative;z-index:2;">
          ${slide.kicker ? `<div style="font-size:10px;font-weight:800;letter-spacing:.15em;text-transform:uppercase;color:${a};background:${a}14;border:1px solid ${a}38;padding:4px 13px;border-radius:999px;margin-bottom:14px;">${escMath(slide.kicker)}</div>` : ''}
          <h1 data-field="title" ${ce} style="font-family:${headFont};font-size:clamp(24px,3.1vw,40px);font-weight:${headWeight};letter-spacing:${headTrack};line-height:1.12;margin:0;color:${ink};overflow-wrap:anywhere;">${escMath(slide.title)}</h1>
          <div style="width:64px;height:3.5px;border-radius:999px;background:linear-gradient(90deg,${a},${b});margin:16px 0 13px;"></div>
          ${slide.subtitle ? `<p data-field="subtitle" ${ce} style="font-size:clamp(13px,1.35vw,16px);color:${muted};margin:0;max-width:95%;line-height:1.5;">${escMath(slide.subtitle)}</p>` : ''}
          ${bulletsHtml}
        </div>
        <div style="flex:0.88;min-width:0;padding:24px 26px 40px 0;display:flex;position:relative;z-index:2;">
          <div style="width:100%;height:100%;border-radius:${radius + 4}px;overflow:hidden;border:1px solid ${cardBorder};background:${surface};box-shadow:0 16px 40px rgba(15,23,42,0.12);">
            <img src="${safeImg}"${imgFbAttr} alt="" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="${imgOnError}"/>
          </div>
        </div>
        ${footer}
      </div>`;
    }
    const scrimId = `axppt-scrim-${slide.slideNumber || 1}`;
    const imgBg = safeImg
      ? `<img src="${safeImg}"${imgFbAttr} crossorigin="anonymous" data-scrim-target="${scrimId}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;" onerror="${imgOnError}"/>
         <div id="${scrimId}" style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,15,30,0.56) 0%,rgba(10,15,30,0.82) 100%);z-index:1;"></div>`
      : `<div style="position:absolute;inset:0;background:radial-gradient(circle at 82% 18%,${a}${isLight ? '16' : '30'},transparent 52%),radial-gradient(circle at 12% 85%,${b}${isLight ? '12' : '26'},transparent 52%),${bg};z-index:0;"></div>`;
    const heroInk = safeImg ? '#FFFFFF' : ink;
    const heroMuted = safeImg ? '#E2E8F0' : muted;
    const glassPanel = safeImg
      ? `background:rgba(8,13,26,0.52);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.16);border-radius:${radius + 6}px;padding:30px 42px;box-shadow:0 20px 50px rgba(0,0,0,0.45);`
      : '';
    const bulletsHtml = (layout === 'closing_cta' && Array.isArray(slide.bullets) && slide.bullets.length)
      ? `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:18px;">
          ${slide.bullets.slice(0, 4).map((bl, idx) => `<div data-field="bullet" data-idx="${idx}" ${ce} style="background:${safeImg ? 'rgba(255,255,255,0.14)' : surface};border:1px solid ${safeImg ? 'rgba(255,255,255,0.26)' : a + '44'};padding:7px 15px;border-radius:999px;font-size:12px;font-weight:600;color:${heroInk};">${escMath(bl)}</div>`).join('')}
        </div>`
      : '';
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${heroInk};display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:40px 54px;font-family:${bodyFont};">
      ${topAccent}${imgBg}
      <div style="position:relative;z-index:2;max-width:86%;display:flex;flex-direction:column;align-items:center;${glassPanel}">
        ${slide.kicker ? `<div style="font-size:10.5px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:${a};background:${a}18;border:1px solid ${a}55;padding:4px 14px;border-radius:999px;margin-bottom:14px;">${escMath(slide.kicker)}</div>` : ''}
        <h1 data-field="title" ${ce} style="font-family:${headFont};font-size:clamp(26px,3.4vw,44px);font-weight:${headWeight};letter-spacing:${headTrack};line-height:1.12;margin:0;color:${heroInk};overflow-wrap:anywhere;">${escMath(slide.title)}</h1>
        <div style="width:60px;height:3px;border-radius:999px;background:linear-gradient(90deg,${a},${b});margin:16px 0 12px;"></div>
        ${slide.subtitle ? `<p data-field="subtitle" ${ce} style="font-size:clamp(13px,1.45vw,17px);color:${heroMuted};margin:0;max-width:88%;line-height:1.48;">${escMath(slide.subtitle)}</p>` : ''}
        ${bulletsHtml}
      </div>
      ${footer}
    </div>`;
  }

  // 2. FULL IMAGE QUOTE (Light = clean magazine split / porcelain card; Dark = atmospheric overlay)
  if (layout === 'full_image_quote') {
    if (isLight) {
      if (safeImg) {
        return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};display:flex;padding:28px 34px 42px;gap:24px;align-items:center;font-family:${bodyFont};">
          ${motifLayer}${topAccent}
          <div style="flex:0.84;height:100%;border-radius:${radius + 4}px;overflow:hidden;border:1px solid ${cardBorder};background:${surface};box-shadow:0 14px 36px rgba(15,23,42,0.10);position:relative;z-index:2;">
            <img src="${safeImg}"${imgFbAttr} alt="" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="${imgOnError}"/>
          </div>
          <div style="flex:1.16;background:${surface};border:1px solid ${cardBorder};border-left:5px solid ${a};border-radius:${radius + 2}px;padding:30px 32px;box-shadow:${cardShadow};position:relative;z-index:2;">
            <div style="font-size:48px;line-height:0.75;color:${a};font-family:Georgia,serif;">“</div>
            <blockquote data-field="quote" ${ce} style="font-family:Georgia,serif;font-size:clamp(18px,2.15vw,26px);font-weight:600;font-style:italic;line-height:1.42;margin:8px 0 18px;color:${surfInk};">${escMath(slide.quote || slide.title)}</blockquote>
            <div data-field="subtitle" ${ce} style="font-size:13px;font-weight:800;letter-spacing:.04em;color:${a};">— ${escMath(slide.quoteAuthor || slide.subtitle || 'Key Insight')}</div>
          </div>
          ${footer}
        </div>`;
      }
      return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};display:flex;flex-direction:column;justify-content:center;align-items:center;padding:42px 58px;font-family:${bodyFont};">
        ${motifLayer}${topAccent}
        <div style="position:relative;z-index:2;width:100%;max-width:88%;background:${surface};border:1px solid ${cardBorder};border-left:5px solid ${a};border-radius:${radius + 4}px;padding:32px 38px;box-shadow:${cardShadow};">
          <div style="font-size:48px;line-height:0.75;color:${a};font-family:Georgia,serif;">“</div>
          <blockquote data-field="quote" ${ce} style="font-family:Georgia,serif;font-size:clamp(19px,2.3vw,28px);font-weight:600;font-style:italic;line-height:1.4;margin:8px 0 18px;color:${surfInk};">${escMath(slide.quote || slide.title)}</blockquote>
          <div data-field="subtitle" ${ce} style="font-size:13.5px;font-weight:800;letter-spacing:.04em;color:${a};">— ${escMath(slide.quoteAuthor || slide.subtitle || 'Key Insight')}</div>
        </div>
        ${footer}
      </div>`;
    }
    const imgBg = safeImg
      ? `<img src="${safeImg}"${imgFbAttr} alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;" onerror="${imgOnError}"/>
         <div style="position:absolute;inset:0;background:linear-gradient(135deg,rgba(6,10,20,0.82),rgba(6,10,20,0.68));z-index:1;"></div>`
      : `<div style="position:absolute;inset:0;background:linear-gradient(135deg,${bg},${surface});z-index:0;"></div>`;
    const qInk = safeImg ? '#FFFFFF' : ink;
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${qInk};display:flex;flex-direction:column;justify-content:center;padding:46px 60px;font-family:${bodyFont};">
      ${topAccent}${imgBg}
      <div style="position:relative;z-index:2;max-width:88%;background:rgba(8,13,26,0.58);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.14);border-left:5px solid ${a};border-radius:${radius + 4}px;padding:28px 34px;">
        <div style="font-size:44px;line-height:0.8;color:${a};font-family:Georgia,serif;">“</div>
        <blockquote data-field="quote" ${ce} style="font-family:Georgia,serif;font-size:clamp(18px,2.3vw,28px);font-weight:600;font-style:italic;line-height:1.38;margin:6px 0 16px;color:${qInk};">${escMath(slide.quote || slide.title)}</blockquote>
        <div data-field="subtitle" ${ce} style="font-size:13.5px;font-weight:800;letter-spacing:.04em;color:${a};">— ${escMath(slide.quoteAuthor || slide.subtitle || 'Key Insight')}</div>
      </div>
      ${footer}
    </div>`;
  }

  // 3. SPLIT IMAGE TEXT / SPLIT TEXT IMAGE
  if (layout === 'split_image_text' || layout === 'split_text_image') {
    const imgRight = layout === 'split_image_text';
    const textCol = `
      <div style="flex:1.15;min-width:0;padding:28px 32px 34px;display:flex;flex-direction:column;justify-content:center;gap:9px;overflow:hidden;position:relative;z-index:2;">
        ${slide.kicker ? `<div style="align-self:flex-start;font-size:9.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${a};background:${a}1A;padding:3px 10px;border-radius:999px;">${escMath(slide.kicker)}</div>` : ''}
        <h2 data-field="title" ${ce} style="font-family:${headFont};font-size:clamp(18px,2.2vw,27px);font-weight:800;letter-spacing:-0.015em;line-height:1.18;margin:0;color:${ink};overflow-wrap:anywhere;">${escMath(slide.title)}</h2>
        ${slide.subtitle ? `<p data-field="subtitle" ${ce} style="font-size:12.5px;color:${muted};margin:0;line-height:1.4;">${escMath(slide.subtitle)}</p>` : ''}
        <div style="margin-top:4px;display:flex;flex-direction:column;gap:7px;">
          ${(slide.bullets || []).slice(0, 5).map((bl, idx) => `
            <div style="display:flex;align-items:flex-start;gap:10px;background:${surface};border:1px solid ${cardBorder};border-left:3px solid ${idx % 2 === 0 ? a : b};border-radius:${Math.max(6, radius - 2)}px;padding:8px 12px;font-size:clamp(11px,1.12vw,13px);line-height:1.38;color:${surfInk};">
              <span style="font-size:10px;font-weight:800;color:${idx % 2 === 0 ? a : b};margin-top:2px;flex-shrink:0;">0${idx + 1}</span>
              <span data-field="bullet" data-idx="${idx}" ${ce} style="flex:1;min-width:0;overflow-wrap:anywhere;">${escMath(bl)}</span>
            </div>`).join('')}
        </div>
        ${slide.callout ? `<div data-field="callout" ${ce} style="margin-top:3px;padding:8px 12px;border-radius:${Math.max(6, radius - 2)}px;background:${a}1C;border:1px solid ${a}44;font-size:11.5px;font-weight:700;color:${ink};">${escMath(slide.callout)}</div>` : ''}
      </div>`;
    const imgCol = `
      <div style="flex:0.85;min-width:0;padding:18px ${imgRight ? '18px 28px 0' : '0 28px 18px'};display:flex;position:relative;z-index:2;">
        <div style="width:100%;height:100%;border-radius:${radius + 2}px;overflow:hidden;border:1px solid ${cardBorder};background:${surface};position:relative;box-shadow:0 14px 34px rgba(0,0,0,0.3);">
          ${safeImg
            ? `<img src="${safeImg}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.display='none'"/>`
            : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;background:linear-gradient(135deg,${a}22,${b}22);color:${surfMuted};font-size:12px;">Click "Swap Live Image" to pick a real photo</div>`}
        </div>
      </div>`;
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};display:flex;flex-direction:${imgRight ? 'row' : 'row-reverse'};font-family:${bodyFont};">
      ${motifLayer}${topAccent}${textCol}${imgCol}${footer}
    </div>`;
  }

  // 4. NEW V5: 3-PHOTO EDITORIAL GALLERY (`photo_collage_trio`)
  if (layout === 'photo_collage_trio') {
    const imgs = (Array.isArray(slide.secondaryImages) && slide.secondaryImages.length)
      ? slide.secondaryImages.slice(0, 3)
      : (safeImg ? [{ url: slide.imageUrl, attribution: slide.imageAttribution }] : []);
    const captions = Array.isArray(slide.photoCaptions) ? slide.photoCaptions : (slide.bullets || []);
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:24px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;flex:1;min-height:0;position:relative;z-index:2;">
        ${[0, 1, 2].map(idx => {
          const item = imgs[idx];
          const cap = captions[idx] || `Visual Highlight ${idx + 1}`;
          const colAccent = [a, b, c][idx % 3];
          return `<div style="background:${surface};border:1px solid ${cardBorder};border-radius:${radius}px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 10px 26px rgba(0,0,0,0.22);">
            <div style="flex:1.45;position:relative;overflow:hidden;background:${surfaceAlt};">
              ${item?.url
                ? `<img src="${esc(item.url)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.display='none'"/>`
                : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,${colAccent}22,${surfaceAlt});color:${surfMuted};font-size:11px;padding:12px;text-align:center;">Photo Slot ${idx + 1}</div>`}
              <span style="position:absolute;top:8px;left:8px;background:rgba(8,13,26,0.78);color:#fff;font-size:9.5px;font-weight:800;padding:2px 8px;border-radius:999px;border:1px solid ${colAccent}88;">0${idx + 1}</span>
            </div>
            <div style="padding:11px 12px;border-top:3px solid ${colAccent};font-size:11.5px;line-height:1.38;color:${surfInk};font-weight:600;" data-field="photoCaption" data-idx="${idx}" ${ce}>${escMath(cap)}</div>
          </div>`;
        }).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 5. NEW V5: HERO STAT + LIVE PHOTO (`stat_hero_split`)
  if (layout === 'stat_hero_split') {
    const hs = slide.heroStat || { value: slide.metrics?.[0]?.value || '3.4×', label: slide.metrics?.[0]?.label || slide.title, delta: slide.metrics?.[0]?.delta || 'Key Benchmark', context: slide.subtitle || '' };
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};display:flex;font-family:${bodyFont};">
      ${motifLayer}${topAccent}
      <div style="flex:1.1;padding:28px 32px 34px;display:flex;flex-direction:column;justify-content:center;gap:12px;position:relative;z-index:2;">
        ${slide.kicker ? `<div style="align-self:flex-start;font-size:9.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${a};background:${a}1A;padding:3px 10px;border-radius:999px;">${escMath(slide.kicker)}</div>` : ''}
        <h2 data-field="title" ${ce} style="font-family:${headFont};font-size:clamp(18px,2.1vw,25px);font-weight:800;margin:0;color:${ink};line-height:1.18;">${escMath(slide.title)}</h2>
        <div style="background:${surface};border:1px solid ${cardBorder};border-left:5px solid ${a};border-radius:${radius}px;padding:18px 20px;box-shadow:0 12px 30px rgba(0,0,0,0.22);">
          <div style="font-family:${headFont};font-size:clamp(34px,4.4vw,56px);font-weight:900;line-height:1.02;color:${a};letter-spacing:-0.03em;">${escMath(hs.value)}</div>
          <div style="font-size:13px;font-weight:800;color:${surfInk};margin-top:6px;">${escMath(hs.label)}</div>
          ${hs.delta ? `<span style="display:inline-block;margin-top:6px;font-size:10.5px;font-weight:800;color:${c};background:${c}20;padding:2px 9px;border-radius:999px;">${escMath(hs.delta)}</span>` : ''}
          ${hs.context ? `<div style="font-size:12px;color:${surfMuted};margin-top:8px;line-height:1.4;">${escMath(hs.context)}</div>` : ''}
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${(slide.bullets || []).slice(0, 3).map((bl, idx) => `<div data-field="bullet" data-idx="${idx}" ${ce} style="font-size:12px;color:${muted};padding-left:10px;border-left:2px solid ${b};line-height:1.38;">${escMath(bl)}</div>`).join('')}
        </div>
      </div>
      <div style="flex:0.9;padding:18px 18px 28px 0;display:flex;position:relative;z-index:2;">
        <div style="width:100%;height:100%;border-radius:${radius + 2}px;overflow:hidden;border:1px solid ${cardBorder};background:${surface};box-shadow:0 16px 36px rgba(0,0,0,0.3);">
          ${safeImg
            ? `<img src="${safeImg}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.display='none'"/>`
            : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,${a}25,${b}25);color:${surfMuted};font-size:12px;">Live Visual Slot</div>`}
        </div>
      </div>
      ${footer}
    </div>`;
  }

  // 6. NEW V5: PROCESS CHEVRON FLOW (`process_chevron_flow`)
  if (layout === 'process_chevron_flow' && Array.isArray(slide.timeline) && slide.timeline.length) {
    const steps = slide.timeline.slice(0, 5);
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="display:grid;grid-template-columns:repeat(${steps.length},minmax(0,1fr));gap:10px;flex:1;align-items:stretch;position:relative;z-index:2;">
        ${steps.map((t, idx) => {
          const col = [a, b, c, a, b][idx % 5];
          const hdrTxt = '#' + ensureReadableColor('080D1A', col, 4.2);
          return `<div style="display:flex;flex-direction:column;gap:10px;">
            <div style="background:${col};color:${hdrTxt};padding:11px 14px;font-weight:800;font-size:11.5px;letter-spacing:.04em;clip-path:polygon(0 0,90% 0,100% 50%,90% 100%,0 100%,8% 50%);padding-left:20px;display:flex;align-items:center;gap:6px;">
              <span>${escMath((() => {
                const num = String(idx + 1).padStart(2, '0');
                const rawStep = String(t.step || '').trim();
                if (!rawStep) return num;
                if (new RegExp('^0?' + (idx + 1) + '\\b').test(rawStep) || /^(step|stage|phase)\s*0?\d+/i.test(rawStep)) return rawStep;
                return num + '  ' + rawStep;
              })())}</span>
            </div>
            <div style="flex:1;background:${surface};border:1px solid ${cardBorder};border-top:3px solid ${col};border-radius:${radius}px;padding:14px;display:flex;flex-direction:column;gap:7px;">
              <div style="font-family:${headFont};font-size:13.5px;font-weight:800;color:${surfInk};line-height:1.25;">${escMath(t.title)}</div>
              <div style="font-size:11.5px;color:${surfMuted};line-height:1.42;">${escMath(t.detail)}</div>
            </div>
          </div>`;
        }).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 7. NEW V5: PROS VS CONS DUEL (`pros_cons_duel`)
  if (layout === 'pros_cons_duel' && slide.prosCons) {
    const pc = slide.prosCons;
    const leftCol = c;
    const rightCol = '#F87171';
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;flex:1;min-height:0;position:relative;z-index:2;">
        <div style="background:${surface};border:1px solid ${cardBorder};border-top:4px solid ${leftCol};border-radius:${radius}px;padding:18px;display:flex;flex-direction:column;gap:10px;">
          <div style="font-family:${headFont};font-size:15.5px;font-weight:800;color:${leftCol};display:flex;align-items:center;gap:8px;"><span>▲</span><span>${escMath(pc.leftTitle || 'Advantages')}</span></div>
          ${(pc.leftItems || []).slice(0, 5).map(it => `<div style="background:${surfaceAlt};border-left:3px solid ${leftCol};border-radius:7px;padding:8px 11px;font-size:12px;line-height:1.4;color:${surfInk};">${escMath(it)}</div>`).join('')}
        </div>
        <div style="background:${surface};border:1px solid ${cardBorder};border-top:4px solid ${rightCol};border-radius:${radius}px;padding:18px;display:flex;flex-direction:column;gap:10px;">
          <div style="font-family:${headFont};font-size:15.5px;font-weight:800;color:${rightCol};display:flex;align-items:center;gap:8px;"><span>▼</span><span>${escMath(pc.rightTitle || 'Risks & Trade-Offs')}</span></div>
          ${(pc.rightItems || []).slice(0, 5).map(it => `<div style="background:${surfaceAlt};border-left:3px solid ${rightCol};border-radius:7px;padding:8px 11px;font-size:12px;line-height:1.4;color:${surfInk};">${escMath(it)}</div>`).join('')}
        </div>
      </div>
      ${footer}
    </div>`;
  }

  // 8. NEW V5: CASE STUDY SPOTLIGHT (`case_study_spotlight`)
  if (layout === 'case_study_spotlight' && slide.caseStudy) {
    const cs = slide.caseStudy;
    const cards = [
      { label: '01 CHALLENGE', body: cs.challenge, col: '#F59E0B' },
      { label: '02 STRATEGY', body: cs.strategy, col: a },
      { label: '03 MEASURED RESULT', body: cs.result, col: c }
    ];
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:22px 34px 34px;display:flex;flex-direction:column;gap:12px;font-family:${bodyFont};">
      ${motifLayer}${topAccent}
      <div style="position:relative;height:36%;border-radius:${radius}px;overflow:hidden;border:1px solid ${cardBorder};background:${surface};display:flex;align-items:flex-end;padding:16px 22px;z-index:2;">
        ${safeImg ? `<img src="${safeImg}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;" onerror="this.style.display='none'"/><div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(6,10,20,0.88),rgba(6,10,20,0.45));z-index:1;"></div>` : ''}
        <div style="position:relative;z-index:2;display:flex;justify-content:space-between;align-items:flex-end;width:100%;gap:14px;">
          <div>
            <div style="font-size:9.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${a};">${escMath(slide.kicker || 'CASE STUDY SPOTLIGHT')}</div>
            <h2 data-field="title" ${ce} style="font-family:${headFont};font-size:clamp(18px,2.1vw,26px);font-weight:800;margin:3px 0 0;color:${safeImg ? '#fff' : ink};">${escMath(cs.entity || slide.title)}</h2>
          </div>
          ${cs.impactMetric ? `<div style="background:${c};color:#${ensureReadableColor('FFFFFF', c, 4.5)};padding:7px 14px;border-radius:10px;font-weight:900;font-size:18px;flex-shrink:0;">${escMath(cs.impactMetric)}</div>` : ''}
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;flex:1;position:relative;z-index:2;">
        ${cards.map(cd => `<div style="background:${surface};border:1px solid ${cardBorder};border-top:4px solid ${cd.col};border-radius:${radius}px;padding:15px;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:10px;font-weight:800;letter-spacing:.1em;color:${cd.col};">${cd.label}</div>
          <div style="font-size:12.5px;color:${surfInk};line-height:1.45;">${escMath(cd.body)}</div>
        </div>`).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 9. NEW V5: 2x2 SWOT / STRATEGIC QUADRANT (`swot_quadrant`)
  if (layout === 'swot_quadrant' && Array.isArray(slide.quadrants) && slide.quadrants.length) {
    const qCols = [c, '#F87171', a, b];
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:24px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:12px;flex:1;min-height:0;position:relative;z-index:2;">
        ${slide.quadrants.slice(0, 4).map((q, idx) => {
          const qc = qCols[idx % 4];
          return `<div style="background:${surface};border:1px solid ${cardBorder};border-left:4px solid ${qc};border-radius:${radius}px;padding:13px 15px;display:flex;flex-direction:column;gap:6px;overflow:hidden;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-family:${headFont};font-size:14px;font-weight:800;color:${surfInk};">${escMath(q.heading)}</span>
              <span style="font-size:9px;font-weight:800;letter-spacing:.08em;color:${qc};background:${qc}20;padding:2px 8px;border-radius:999px;">${escMath(q.tag)}</span>
            </div>
            <ul style="margin:0;padding-left:16px;font-size:11.5px;color:${surfMuted};line-height:1.4;">
              ${(q.points || []).slice(0, 3).map(pt => `<li>${escMath(pt)}</li>`).join('')}
            </ul>
          </div>`;
        }).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 10. NEW V5: VISUAL FUNNEL / PYRAMID (`funnel_pyramid`)
  if (layout === 'funnel_pyramid' && Array.isArray(slide.funnel) && slide.funnel.length) {
    const tiers = slide.funnel.slice(0, 5);
    const cols = [a, b, c, '#F59E0B', '#F472B6'];
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:24px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:10px;position:relative;z-index:2;">
        ${tiers.map((f, idx) => {
          const widthPct = Math.max(52, 100 - idx * 11);
          const col = cols[idx % cols.length];
          return `<div style="width:${widthPct}%;background:${surface};border:1px solid ${cardBorder};border-left:5px solid ${col};border-radius:${radius}px;padding:11px 18px;display:flex;align-items:center;justify-content:space-between;gap:14px;box-shadow:0 8px 20px rgba(0,0,0,0.18);">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;">
              <span style="width:26px;height:26px;border-radius:50%;background:${col};color:#${ensureReadableColor("FFFFFF", col, 4.5)};font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${idx + 1}</span>
              <div style="min-width:0;">
                <div style="font-family:${headFont};font-size:13.5px;font-weight:800;color:${surfInk};">${escMath(f.stage)}</div>
                <div style="font-size:11.5px;color:${surfMuted};line-height:1.35;">${escMath(f.detail)}</div>
              </div>
            </div>
            ${f.metric ? `<span style="font-family:${headFont};font-size:17px;font-weight:900;color:${col};flex-shrink:0;">${escMath(f.metric)}</span>` : ''}
          </div>`;
        }).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 11. NEW V5: ARCHITECTURAL STACK LAYERS (`architectural_layers`)
  if (layout === 'architectural_layers' && Array.isArray(slide.layers) && slide.layers.length) {
    const layers = slide.layers.slice(0, 5);
    const cols = [a, b, c, '#F59E0B', '#60A5FA'];
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:24px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:10px;position:relative;z-index:2;">
        ${layers.map((l, idx) => {
          const col = cols[idx % cols.length];
          return `<div style="display:flex;align-items:stretch;background:${surface};border:1px solid ${cardBorder};border-radius:${radius}px;overflow:hidden;flex:1;">
            <div style="width:24%;background:${col}20;border-right:3px solid ${col};padding:10px 14px;display:flex;flex-direction:column;justify-content:center;">
              <div style="font-size:9.5px;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:${col};">${escMath(l.tier)}</div>
              <div style="font-family:${headFont};font-size:13.5px;font-weight:800;color:${surfInk};margin-top:2px;">${escMath(l.title)}</div>
            </div>
            <div style="flex:1;padding:10px 16px;display:flex;flex-direction:column;justify-content:center;gap:6px;">
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${(l.components || []).slice(0, 5).map(cp => `<span style="background:${surfaceAlt};border:1px solid ${col}55;color:${surfInk};font-size:10.5px;font-weight:700;padding:3px 9px;border-radius:6px;">${escMath(cp)}</span>`).join('')}
              </div>
              ${l.detail ? `<div style="font-size:11.5px;color:${surfMuted};line-height:1.35;">${escMath(l.detail)}</div>` : ''}
            </div>
          </div>`;
        }).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 12. KPI SPOTLIGHT
  if (layout === 'kpi_spotlight' && Array.isArray(slide.metrics) && slide.metrics.length) {
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="display:grid;grid-template-columns:repeat(${Math.min(slide.metrics.length, 4)},minmax(0,1fr));gap:14px;flex:1;align-items:stretch;position:relative;z-index:2;">
        ${slide.metrics.slice(0, 4).map((m, idx) => `
          <div style="background:${surface};border:1px solid ${cardBorder};border-top:4px solid ${[a, b, c, a][idx % 4]};border-radius:${radius}px;padding:18px 16px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 8px 24px rgba(0,0,0,0.18);">
            <div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:${surfMuted};">${escMath(m.label)}</div>
            <div style="font-family:${headFont};font-size:clamp(22px,2.7vw,34px);font-weight:900;color:${[a, b, c, a][idx % 4]};margin:8px 0;line-height:1.12;overflow-wrap:anywhere;">${escMath(m.value)}</div>
            <div>
              ${m.delta ? `<div style="display:inline-block;font-size:10.5px;font-weight:700;padding:3px 9px;border-radius:999px;background:${[a, b, c, a][idx % 4]}24;color:${[a, b, c, a][idx % 4]};margin-bottom:6px;">${escMath(m.delta)}</div>` : ''}
              ${m.note ? `<div style="font-size:12px;color:${surfMuted};line-height:1.38;">${escMath(m.note)}</div>` : ''}
            </div>
          </div>`).join('')}
      </div>
      ${slide.callout ? `<div data-field="callout" ${ce} style="margin-top:12px;padding:8px 12px;border-radius:8px;background:${surface};border-left:3px solid ${a};font-size:12px;color:${surfInk};position:relative;z-index:2;">${escMath(slide.callout)}</div>` : ''}
      ${footer}
    </div>`;
  }

  // 13. TIMELINE ROADMAP
  if (layout === 'timeline_roadmap' && Array.isArray(slide.timeline) && slide.timeline.length) {
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="position:relative;display:grid;grid-template-columns:repeat(${Math.min(slide.timeline.length, 5)},minmax(0,1fr));gap:12px;flex:1;align-items:stretch;padding-top:10px;z-index:2;">
        ${slide.timeline.slice(0, 5).map((t, idx) => `
          <div style="background:${surface};border:1px solid ${cardBorder};border-top:3px solid ${[a, b, c][idx % 3]};border-radius:${radius}px;padding:16px 14px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="width:24px;height:24px;border-radius:50%;background:${[a, b, c][idx % 3]};color:#${ensureReadableColor("FFFFFF", [a, b, c][idx % 3], 4.5)};font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${idx + 1}</span>
              <span style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:${[a, b, c][idx % 3]};">${escMath(t.step)}</span>
            </div>
            <div style="font-family:${headFont};font-size:14px;font-weight:800;color:${surfInk};line-height:1.25;">${escMath(t.title)}</div>
            <div style="font-size:12px;color:${surfMuted};line-height:1.42;">${escMath(t.detail)}</div>
          </div>`).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 14. COMPARISON MATRIX
  if (layout === 'comparison_matrix' && slide.table && Array.isArray(slide.table.headers)) {
    const hdrText = '#' + ensureReadableColor('080D1A', a, 4.5);
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="flex:1;overflow:hidden;border-radius:${radius}px;border:1px solid ${cardBorder};background:${surface};position:relative;z-index:2;">
        <table style="width:100%;height:100%;border-collapse:collapse;font-size:12.5px;">
          <thead>
            <tr style="background:${a};">
              ${slide.table.headers.map(h => `<th style="text-align:left;padding:10px 14px;font-weight:800;color:${hdrText};">${escMath(h)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${(slide.table.rows || []).slice(0, 6).map((row, rIdx) => `
              <tr style="background:${rIdx % 2 === 1 ? surfaceAlt : surface};">
                ${(Array.isArray(row) ? row : [row]).map((cell, cIdx) => `<td style="padding:9px 14px;color:${cIdx === 0 ? surfInk : surfMuted};font-weight:${cIdx === 0 ? 700 : 500};border-bottom:1px solid ${cardBorder};">${escMath(cell)}</td>`).join('')}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      ${footer}
    </div>`;
  }

  // 15. DATA CHART (6 CHART TYPES)
  if (layout === 'data_chart' && slide.chart && Array.isArray(slide.chart.labels)) {
    const chartId = `axppt-chart-${slide.slideNumber || 1}-${Math.random().toString(36).slice(2, 6)}`;
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="display:flex;gap:16px;flex:1;min-height:0;align-items:stretch;position:relative;z-index:2;">
        <div style="flex:1.45;min-width:0;min-height:0;background:${surface};border:1px solid ${cardBorder};box-shadow:${cardShadow};border-radius:${radius}px;padding:16px 18px;display:flex;flex-direction:column;overflow:hidden;">
          <div style="position:relative;flex:1;width:100%;min-height:0;">
            <canvas id="${chartId}" data-axppt-chart="${esc(JSON.stringify(slide.chart))}" data-axppt-color="${esc(a)}" data-axppt-color-b="${esc(b)}" data-axppt-ink="${esc(surfInk)}" data-axppt-light="${isLight ? '1' : '0'}"></canvas>
          </div>
        </div>
        ${((slide.bullets && slide.bullets.length) || slide.chart.insightCallout) ? `<div style="flex:0.85;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:10px;">
          ${slide.chart.insightCallout ? `<div style="background:${a}14;border:1px solid ${a}40;border-radius:9px;padding:9px 12px;font-size:11.5px;font-weight:700;color:${ink};line-height:1.38;">${escMath(slide.chart.insightCallout)}</div>` : ''}
          ${(slide.bullets || []).slice(0, 4).map((bl, idx) => `
            <div style="background:${surface};border:1px solid ${cardBorder};border-left:3px solid ${idx % 2 === 0 ? a : b};border-radius:8px;padding:10px 12px;font-size:12px;line-height:1.42;color:${surfInk};" data-field="bullet" data-idx="${idx}" ${ce}>${escMath(bl)}</div>`).join('')}
        </div>` : ''}
      </div>
      ${footer}
    </div>`;
  }

  // 15B. HUB & SPOKE FLYWHEEL (PROGRAMMATIC VECTOR DIAGRAM)
  if (layout === 'flywheel_hub' && slide.flywheel && Array.isArray(slide.flywheel.nodes) && slide.flywheel.nodes.length) {
    const nodes = slide.flywheel.nodes.slice(0, 6);
    const n = nodes.length;
    const cx = 50, cy = 50, rx = 34, ry = 33;
    const nodePos = nodes.map((_, i) => {
      const ang = (-Math.PI / 2) + (i * 2 * Math.PI / n);
      return { x: cx + rx * Math.cos(ang), y: cy + ry * Math.sin(ang) };
    });
    const svgArcs = nodePos.map((p, i) => {
      const next = nodePos[(i + 1) % n];
      const mx = (p.x + next.x) / 2 + (cx - (p.x + next.x) / 2) * -0.18;
      const my = (p.y + next.y) / 2 + (cy - (p.y + next.y) / 2) * -0.18;
      return `<path d="M ${p.x.toFixed(1)} ${p.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${next.x.toFixed(1)} ${next.y.toFixed(1)}" fill="none" stroke="${i % 2 === 0 ? a : b}" stroke-width="0.65" stroke-dasharray="1.6 1.1" opacity="0.7"/>`;
    }).join('');
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="position:relative;flex:1;min-height:0;z-index:2;">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;">
          <circle cx="50" cy="50" r="33" fill="none" stroke="${cardBorder}" stroke-width="0.5"/>
          ${svgArcs}
        </svg>
        <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:154px;height:154px;border-radius:50%;background:linear-gradient(135deg,${a},${b});color:#FFFFFF;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:14px;box-shadow:0 12px 32px ${a}44;">
          <div style="font-size:9px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;opacity:0.85;margin-bottom:3px;">CORE ENGINE</div>
          <div style="font-family:${headFont};font-size:13.5px;font-weight:800;line-height:1.2;">${escMath(slide.flywheel.core || slide.title)}</div>
        </div>
        ${nodes.map((nd, i) => `
          <div style="position:absolute;left:${nodePos[i].x.toFixed(1)}%;top:${nodePos[i].y.toFixed(1)}%;transform:translate(-50%,-50%);width:225px;background:${surface};border:1px solid ${cardBorder};border-top:3px solid ${[a, b, c][i % 3]};border-radius:${radius}px;padding:10px 12px;box-shadow:${cardShadow};">
            <div style="font-size:11.5px;font-weight:800;color:${surfInk};margin-bottom:3px;">${escMath(nd.label)}</div>
            <div style="font-size:10.5px;color:${surfMuted};line-height:1.35;">${escMath(nd.detail)}</div>
          </div>`).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 15C. PLOTTED 2x2 STRATEGIC QUADRANT (REAL COORDINATE DOTS & AXES)
  if (layout === 'plotted_quadrant' && slide.plottedQuadrant && Array.isArray(slide.plottedQuadrant.points)) {
    const pq = slide.plottedQuadrant;
    const ql = pq.quadrantLabels || ['Emerging', 'Leaders', 'Niche', 'Scalers'];
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 36px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="position:relative;flex:1;min-height:0;display:flex;gap:14px;z-index:2;">
        <div style="flex:1;position:relative;background:${surface};border:1px solid ${cardBorder};border-radius:${radius}px;box-shadow:${cardShadow};overflow:hidden;">
          <div style="position:absolute;left:50%;top:0;bottom:0;width:1px;background:${cardBorder};"></div>
          <div style="position:absolute;top:50%;left:0;right:0;height:1px;background:${cardBorder};"></div>
          <div style="position:absolute;top:10px;left:14px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:${surfMuted};opacity:0.65;">${escMath(ql[0])}</div>
          <div style="position:absolute;top:10px;right:14px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:${a};">${escMath(ql[1])}</div>
          <div style="position:absolute;bottom:24px;left:14px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:${surfMuted};opacity:0.65;">${escMath(ql[2])}</div>
          <div style="position:absolute;bottom:24px;right:14px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:${surfMuted};opacity:0.65;">${escMath(ql[3])}</div>
          ${pq.points.map(pt => `
            <div style="position:absolute;left:${pt.x}%;bottom:${pt.y}%;transform:translate(-50%,50%);display:flex;flex-direction:column;align-items:center;gap:3px;">
              <div style="width:${pt.highlight ? 16 : 12}px;height:${pt.highlight ? 16 : 12}px;border-radius:50%;background:${pt.highlight ? a : b};border:2.5px solid ${surface};box-shadow:0 2px 10px ${pt.highlight ? a : b}66;"></div>
              <div style="font-size:10.5px;font-weight:${pt.highlight ? 800 : 600};color:${surfInk};background:${surface}EE;padding:2px 7px;border-radius:999px;border:1px solid ${pt.highlight ? a : cardBorder};white-space:nowrap;">${escMath(pt.label)}</div>
            </div>`).join('')}
          <div style="position:absolute;bottom:6px;left:50%;transform:translateX(-50%);font-size:10px;font-weight:700;color:${surfMuted};">${escMath(pq.xAxisLabel || 'Execution →')}</div>
          <div style="position:absolute;left:8px;top:50%;transform:translateY(-50%) rotate(-90deg);transform-origin:left center;font-size:10px;font-weight:700;color:${surfMuted};white-space:nowrap;">${escMath(pq.yAxisLabel || 'Impact →')}</div>
        </div>
      </div>
      ${footer}
    </div>`;
  }

  // 15D. QUANTITATIVE WATERFALL BRIDGE CHART
  if (layout === 'waterfall_bridge' && slide.waterfall && Array.isArray(slide.waterfall.steps) && slide.waterfall.steps.length) {
    const steps = slide.waterfall.steps.slice(0, 7);
    const unit = slide.waterfall.unit || '';
    let running = 0;
    const bars = steps.map((st, idx) => {
      const val = Number(st.value) || 0;
      const isTot = Boolean(st.isTotal || idx === 0 || idx === steps.length - 1);
      const start = isTot ? 0 : running;
      const end = isTot ? val : running + val;
      running = end;
      return { label: st.label, val, isTot, lo: Math.min(start, end), hi: Math.max(start, end) };
    });
    const maxVal = Math.max(1, ...bars.map(x => x.hi));
    const minVal = Math.min(0, ...bars.map(x => x.lo));
    const span = Math.max(1, maxVal - minVal);
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 36px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="flex:1;min-height:0;background:${surface};border:1px solid ${cardBorder};border-radius:${radius}px;box-shadow:${cardShadow};padding:22px 24px 16px;display:flex;align-items:flex-end;gap:14px;position:relative;z-index:2;">
        ${bars.map(br => {
          const botPct = ((br.lo - minVal) / span) * 76 + 10;
          const hPct = Math.max(5, ((br.hi - br.lo) / span) * 76);
          const col = br.isTot ? a : (br.val >= 0 ? '#059669' : '#DC2626');
          const sign = !br.isTot && br.val > 0 ? '+' : '';
          return `<div style="flex:1;height:100%;position:relative;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;">
            <div style="position:absolute;bottom:${botPct.toFixed(1)}%;height:${hPct.toFixed(1)}%;width:72%;background:${col};border-radius:6px;display:flex;align-items:flex-start;justify-content:center;box-shadow:0 4px 12px ${col}33;">
              <span style="position:absolute;top:-20px;font-size:11px;font-weight:800;color:${surfInk};white-space:nowrap;">${sign}${formatCompactTick(br.val)}${esc(unit)}</span>
            </div>
            <div style="font-size:10.5px;font-weight:600;color:${surfMuted};text-align:center;line-height:1.2;max-width:100%;overflow:hidden;text-overflow:ellipsis;">${escMath(br.label)}</div>
          </div>`;
        }).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 16. BENTO GRID (DENSITY-ADAPTIVE HEIGHT)
  if (layout === 'bento_grid' && Array.isArray(slide.columns) && slide.columns.length) {
    return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 34px 34px;display:flex;flex-direction:column;font-family:${bodyFont};">
      ${motifLayer}${topAccent}${headerHtml}
      <div style="display:grid;grid-template-columns:repeat(${Math.min(slide.columns.length, 4)},minmax(0,1fr));gap:14px;flex:1;align-content:center;align-items:stretch;position:relative;z-index:2;">
        ${slide.columns.slice(0, 4).map((col, idx) => `
          <div style="background:${surface};border:1px solid ${cardBorder};border-top:3px solid ${[a, b, c, a][idx % 4]};border-radius:${radius}px;padding:16px;display:flex;flex-direction:column;gap:8px;">
            ${col.tag ? `<span style="align-self:flex-start;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:${[a, b, c, a][idx % 4]};background:${[a, b, c, a][idx % 4]}20;padding:2px 8px;border-radius:6px;">${escMath(col.tag)}</span>` : ''}
            <div style="font-family:${headFont};font-size:15px;font-weight:800;color:${surfInk};line-height:1.25;">${escMath(col.heading)}</div>
            ${col.body ? `<div style="font-size:12px;color:${surfMuted};line-height:1.42;">${escMath(col.body)}</div>` : ''}
            ${Array.isArray(col.points) && col.points.length ? `<ul style="margin:4px 0 0;padding-left:16px;font-size:11.5px;color:${surfInk};line-height:1.45;">${col.points.slice(0, 3).map(pt => `<li>${escMath(pt)}</li>`).join('')}</ul>` : ''}
          </div>`).join('')}
      </div>
      ${footer}
    </div>`;
  }

  // 17. EXECUTIVE BRIEF / BULLET POINTS
  return `<div style="position:relative;width:100%;height:100%;background:${bg};color:${ink};padding:26px 38px 36px;display:flex;flex-direction:column;font-family:${bodyFont};">
    ${motifLayer}${topAccent}${headerHtml}
    <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:10px;position:relative;z-index:2;">
      ${(slide.bullets || []).slice(0, 6).map((bl, idx) => `
        <div style="display:flex;align-items:flex-start;gap:12px;background:${surface};border:1px solid ${cardBorder};border-left:3px solid ${idx % 2 === 0 ? a : b};border-radius:${Math.max(6, radius - 2)}px;padding:10px 14px;">
          <span style="width:22px;height:22px;border-radius:6px;background:${(idx % 2 === 0 ? a : b)}25;color:${idx % 2 === 0 ? a : b};font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">0${idx + 1}</span>
          <span data-field="bullet" data-idx="${idx}" ${ce} style="font-size:13.5px;line-height:1.42;color:${surfInk};flex:1;">${escMath(bl)}</span>
        </div>`).join('')}
    </div>
    ${slide.callout ? `<div data-field="callout" ${ce} style="margin-top:12px;padding:9px 14px;border-radius:8px;background:${a}1C;border:1px solid ${a}44;font-size:12.5px;font-weight:700;color:${ink};position:relative;z-index:2;">${escMath(slide.callout)}</div>` : ''}
    ${footer}
  </div>`;
}

function formatCompactTick(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return String(val ?? '');
  const abs = Math.abs(n);
  if (abs >= 1e9) return (n / 1e9).toFixed(abs >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'B';
  if (abs >= 1e6) return (n / 1e6).toFixed(abs >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (abs >= 1e3) return (n / 1e3).toFixed(abs >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K';
  return String(Math.round(n * 100) / 100);
}

function hydrateChartsInContainer(container) {
  if (typeof window === 'undefined' || typeof window.Chart === 'undefined') return;
  const canvases = container.querySelectorAll('canvas[data-axppt-chart]');
  canvases.forEach(cv => {
    try {
      const existing = typeof window.Chart.getChart === 'function' ? window.Chart.getChart(cv) : null;
      if (existing) existing.destroy();

      const spec = JSON.parse(cv.getAttribute('data-axppt-chart') || '{}');
      const accent = cv.getAttribute('data-axppt-color') || '#1D4ED8';
      const accentB = cv.getAttribute('data-axppt-color-b') || '#0F766E';
      const ink = cv.getAttribute('data-axppt-ink') || '#0F172A';
      const isLight = cv.getAttribute('data-axppt-light') === '1';
      const gridCol = isLight ? 'rgba(15,23,42,0.075)' : 'rgba(248,250,252,0.09)';

      const rawLabels = Array.isArray(spec.labels) ? spec.labels : [];
      const rawVals = Array.isArray(spec.values) ? spec.values : [];
      const count = Math.min(rawLabels.length, rawVals.length, 8);
      const labels = rawLabels.slice(0, count).map(l => wrapChartLabelLines(l, 14));
      const values = rawVals.slice(0, count).map(v => {
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
      });

      const rawType = spec.type || 'bar';
      const chartJsType = (rawType === 'horizontal_bar' || rawType === 'stacked_bar') ? 'bar' : (rawType === 'area' ? 'line' : (['bar', 'line', 'doughnut', 'radar', 'scatter'].includes(rawType) ? rawType : 'bar'));
      const isRadial = chartJsType === 'doughnut' || chartJsType === 'radar';
      const isHoriz = rawType === 'horizontal_bar';
      const paletteSet = [accent, accentB, '#059669', '#D97706', '#7C3AED', '#0284C7', '#E11D48', '#4F46E5'];

      new window.Chart(cv.getContext('2d'), {
        type: chartJsType,
        data: {
          labels,
          datasets: [{
            label: formatMathForDisplay(spec.seriesName || 'Value') + (spec.unit ? ` (${spec.unit})` : ''),
            data: values,
            fill: rawType === 'area' || rawType === 'radar',
            tension: 0.32,
            maxBarThickness: 42,
            borderRadius: chartJsType === 'bar' ? 6 : 0,
            pointRadius: chartJsType === 'line' ? 4 : 3,
            pointHoverRadius: 6,
            backgroundColor: chartJsType === 'doughnut'
              ? paletteSet.slice(0, Math.max(1, count))
              : (rawType === 'area' || rawType === 'radar' ? accent + '30' : accent + 'E0'),
            borderColor: chartJsType === 'doughnut' ? (isLight ? '#FFFFFF' : '#0F172A') : accent,
            borderWidth: chartJsType === 'doughnut' ? 2 : 2.2
          }]
        },
        options: {
          indexAxis: isHoriz ? 'y' : 'x',
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 350 },
          layout: { padding: { top: 8, right: 14, bottom: 4, left: 4 } },
          cutout: chartJsType === 'doughnut' ? '60%' : undefined,
          plugins: {
            legend: {
              display: true,
              position: chartJsType === 'doughnut' ? 'bottom' : 'top',
              labels: { color: ink, boxWidth: 11, padding: 12, font: { size: 11, weight: '600' } }
            },
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.dataset.label || ''}: ${formatCompactTick(ctx.parsed?.y ?? ctx.parsed?.x ?? ctx.parsed)}`
              }
            }
          },
          scales: isRadial ? (chartJsType === 'radar' ? {
            r: {
              beginAtZero: true,
              angleLines: { color: gridCol },
              grid: { color: gridCol },
              pointLabels: { color: ink, font: { size: 10.5, weight: '600' } },
              ticks: { display: false }
            }
          } : {}) : {
            x: {
              beginAtZero: isHoriz,
              ticks: {
                color: ink,
                font: { size: 10.5, weight: '500' },
                maxRotation: 0,
                autoSkip: false,
                callback: isHoriz ? (v) => formatCompactTick(v) : undefined
              },
              grid: { display: isHoriz, color: gridCol }
            },
            y: {
              beginAtZero: !isHoriz,
              ticks: {
                color: ink,
                font: { size: 10.5, weight: '500' },
                maxTicksLimit: 6,
                callback: !isHoriz ? (v) => formatCompactTick(v) : undefined
              },
              grid: { display: !isHoriz, color: gridCol }
            }
          }
        }
      });
    } catch {}
  });
}

// ============================================================================
// DUAL-PATH FAILSAFE 16:9 PPTX EXPORTER (ALL 20 ARCHETYPES, LAYOUT_WIDE)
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

function getTargetAspectForLayout(layout, isSecondary = false) {
  if (isSecondary || layout === 'photo_collage_trio') return 3.87 / 3.15;
  if (layout === 'split_image_text' || layout === 'split_text_image' || layout === 'stat_hero_split') return 5.38 / 6.15;
  if (layout === 'case_study_spotlight') return 12.13 / 2.35;
  return 13.333 / 7.5;
}

async function cropImageDataUriToAspect(dataUri, targetAspect) {
  if (!dataUri || !dataUri.startsWith('data:image/')) return null;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return transcodeToJpegDataUri(dataUri);
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const natW = img.naturalWidth || 1200;
          const natH = img.naturalHeight || 800;
          const natAspect = natW / natH;
          let sx = 0, sy = 0, sw = natW, sh = natH;
          if (targetAspect && Math.abs(natAspect - targetAspect) > 0.03) {
            if (natAspect > targetAspect) {
              sw = Math.round(natH * targetAspect);
              sx = Math.round((natW - sw) / 2);
            } else {
              sh = Math.round(natW / targetAspect);
              // Upper-third focal bias (0.36) prevents slicing heads/subjects on tall photos
              sy = Math.round((natH - sh) * 0.36);
            }
          }
          const maxDim = 1600;
          const scale = Math.min(1, maxDim / Math.max(sw, sh));
          const cw = Math.max(1, Math.round(sw * scale));
          const ch = Math.max(1, Math.round(sh * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
          resolve(canvas.toDataURL('image/jpeg', 0.92));
        } catch {
          transcodeToJpegDataUri(dataUri).then(resolve);
        }
      };
      img.onerror = () => transcodeToJpegDataUri(dataUri).then(resolve);
      img.src = dataUri;
    } catch {
      transcodeToJpegDataUri(dataUri).then(resolve);
    }
  });
}

async function hydrateImageForPptx(url, targetAspect = null, fallbackUrls = []) {
  const queue = [url, ...(Array.isArray(fallbackUrls) ? fallbackUrls : [])].filter(Boolean);
  const tried = new Set();
  for (const candidate of queue) {
    if (tried.has(candidate)) continue;
    tried.add(candidate);
    if (candidate.startsWith('data:image/')) {
      const out = targetAspect ? await cropImageDataUriToAspect(candidate, targetAspect) : await transcodeToJpegDataUri(candidate);
      if (out) return out;
      continue;
    }
    try {
      const res = await fetch('/api/image-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'proxy', url: candidate })
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && data.ok && data.dataUri) {
        const out = targetAspect ? await cropImageDataUriToAspect(data.dataUri, targetAspect) : await transcodeToJpegDataUri(data.dataUri);
        if (out) return out;
      }
    } catch {}
  }
  return null;
}

function fitFontSize(text, baseSize, maxCharsAtBase, minSize = 11) {
  const len = String(text || '').length;
  if (len <= maxCharsAtBase) return baseSize;
  const ratio = maxCharsAtBase / len;
  return Math.max(minSize, Math.round(baseSize * Math.sqrt(ratio)));
}

async function triggerServerFailsafePptx(payload, safeFileName, setProgress, imageMap = null, secondaryImageMap = null) {
  if (setProgress) setProgress('Switching to server-side 16:9 failsafe OOXML builder...');
  const enriched = JSON.parse(JSON.stringify(payload));
  if (Array.isArray(enriched.slides)) {
    for (const s of enriched.slides) {
      if (imageMap && imageMap.size > 0) {
        const uri = imageMap.get(s.slideNumber);
        if (uri && uri.length < 900_000) s.imageDataUri = uri;
      }
      if (secondaryImageMap && secondaryImageMap.size > 0) {
        const secList = secondaryImageMap.get(s.slideNumber);
        if (Array.isArray(secList) && secList.length) {
          s.secondaryImageDataUris = secList.filter(u => u && u.length < 650_000).slice(0, 3);
        }
      }
    }
  }
  const res = await fetch('/api/pptx-export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(enriched)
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

export function buildPptxSlidesWithPptxGen(pptx, payload, imageMap = new Map(), secondaryImageMap = new Map()) {
  const slides = Array.isArray(payload.slides) ? payload.slides : [];
  const palette = getPalette(payload);

  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'ArixAI Presentation Studio';
  pptx.company = 'ArixAI';
  pptx.subject = formatMathForDisplay(payload.metadata?.title || 'Presentation');

  const W = 13.333;
  const H = 7.5;
  const isLightDeck = palette.mode !== 'dark';
  const bgHex = hexNoHash(palette.bg, isLightDeck ? 'FFFFFF' : '080D1A');
  const surfHex = hexNoHash(palette.surface, isLightDeck ? 'F8FAFC' : '111A2E');
  const surfAltHex = hexNoHash(palette.surfaceAlt, isLightDeck ? 'F1F5F9' : '17233D');
  const inkHex = ensureReadableColor(palette.ink || (isLightDeck ? '0F172A' : 'F8FAFC'), bgHex, 6.0);
  const mutedHex = ensureReadableColor(palette.muted || (isLightDeck ? '475569' : 'CBD5E1'), bgHex, 4.6);
  const surfInkHex = ensureReadableColor(palette.ink || (isLightDeck ? '0F172A' : 'F8FAFC'), surfHex, 6.0);
  const surfMutedHex = ensureReadableColor(palette.muted || (isLightDeck ? '475569' : 'CBD5E1'), surfHex, 4.4);
  const accHex = hexNoHash(palette.a, isLightDeck ? '2563EB' : '38BDF8');
  const accBHex = hexNoHash(palette.b, isLightDeck ? '7C3AED' : 'A78BFA');
  const accCHex = hexNoHash(palette.c, isLightDeck ? '059669' : '34D399');
  const headFace = palette.headingFont || 'Segoe UI';
  const bodyFace = palette.bodyFont || 'Segoe UI';
  const borderCol = isLightDeck ? 'E2E8F0' : '27344E';

  // NON-REMOVABLE SLIDE MASTER ARIXAI WATERMARK:
  // Defined on ARIX_MASTER so it lives in the Slide Master layer (non-selectable on normal slides!)
  const hasMasterApi = typeof pptx.defineSlideMaster === 'function';
  if (hasMasterApi) {
    const wmMarkCol = isLightDeck ? '64748B' : '94A3B8';
    const wmPillBg = isLightDeck ? 'F1F5F9' : '111A2E';
    const wmPillLine = isLightDeck ? 'CBD5E1' : '334155';
    try {
      pptx.defineSlideMaster({
        title: 'ARIX_MASTER',
        background: { color: bgHex },
        objects: [
          // Whisper-subtle diagonal Slide Master watermark imprint
          {
            text: {
              text: 'ArixAI',
              options: {
                x: 3.1, y: 2.65, w: 7.1, h: 1.9,
                fontFace: headFace, fontSize: 64, bold: true, charSpacing: 8,
                color: wmMarkCol, transparency: 94, align: 'center', valign: 'middle', rotate: 345
              }
            }
          },
          // Tasteful bottom-left locked Slide Master ArixAI brand badge
          {
            rect: {
              x: 0.52, y: 7.05, w: 2.05, h: 0.28,
              fill: { color: wmPillBg, transparency: 14 },
              line: { color: wmPillLine, width: 0.6 }
            }
          },
          {
            text: {
              text: [
                { text: '◆ ', options: { color: accHex, bold: true, fontSize: 9, fontFace: bodyFace } },
                { text: 'ArixAI', options: { color: wmMarkCol, bold: true, fontSize: 9, fontFace: bodyFace } },
                { text: '  •  Studio', options: { color: wmMarkCol, fontSize: 8, fontFace: bodyFace } }
              ],
              options: { x: 0.58, y: 7.05, w: 1.95, h: 0.28, valign: 'middle' }
            }
          }
        ]
      });
    } catch {}
  }

  let warnings = 0;

  const drawHeader = (slide, kickerTxt, titleTxt, subTxt) => {
    if (kickerTxt) slide.addText(kickerTxt, { x: 0.6, y: 0.34, w: 12.13, h: 0.28, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 2, color: accHex });
    slide.addText(titleTxt, { x: 0.6, y: 0.62, w: 12.13, h: 0.68, fontFace: headFace, fontSize: fitFontSize(titleTxt, 26, 48, 19), bold: true, color: inkHex });
    if (subTxt) slide.addText(subTxt, { x: 0.6, y: 1.3, w: 12.13, h: 0.4, fontFace: bodyFace, fontSize: 12.5, color: mutedHex });
  };

  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    const slide = hasMasterApi ? pptx.addSlide({ masterName: 'ARIX_MASTER' }) : pptx.addSlide();
    slide.background = { color: bgHex };

    try {
      const imgData = imageMap.get(s.slideNumber) || null;
      const secImgs = secondaryImageMap.get(s.slideNumber) || [];
      const layout = s.layout || 'split_image_text';
      const isFullPhoto = !isLightDeck && Boolean(imgData) && ['title_slide', 'section_divider', 'full_image_quote', 'closing_cta'].includes(layout);

      // Top tri-tone editorial accent bar
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W * 0.45, h: 0.07, fill: { color: accHex }, line: { type: 'none' } });
      slide.addShape(pptx.ShapeType.rect, { x: W * 0.45, y: 0, w: W * 0.35, h: 0.07, fill: { color: accBHex }, line: { type: 'none' } });
      slide.addShape(pptx.ShapeType.rect, { x: W * 0.80, y: 0, w: W * 0.20, h: 0.07, fill: { color: accCHex }, line: { type: 'none' } });
      if (!isFullPhoto) {
        const tex = palette.texture || palette.motif || 'silk-aurora';
        if (tex === 'editorial-frame' || tex === 'fine-paper') {
          slide.addShape(pptx.ShapeType.rect, { x: 0.22, y: 0.2, w: 12.893, h: 6.76, fill: { type: 'none' }, line: { color: borderCol, width: 0.6 } });
        } else if (tex === 'blueprint-grid') {
          slide.addShape(pptx.ShapeType.rect, { x: 0.22, y: 0.2, w: 0.26, h: 0.03, fill: { color: accHex }, line: { type: 'none' } });
          slide.addShape(pptx.ShapeType.rect, { x: 0.22, y: 0.2, w: 0.03, h: 0.26, fill: { color: accHex }, line: { type: 'none' } });
          slide.addShape(pptx.ShapeType.rect, { x: 12.85, y: 6.92, w: 0.26, h: 0.03, fill: { color: accBHex }, line: { type: 'none' } });
        } else if (tex === 'obsidian-glass' || tex === 'silk-aurora') {
          slide.addShape(pptx.ShapeType.rect, { x: 10.6, y: 7.42, w: 2.733, h: 0.08, fill: { color: accBHex }, line: { type: 'none' } });
        }
      }

      if (s.speakerNotes && typeof slide.addNotes === 'function') {
        slide.addNotes(formatMathForDisplay(s.speakerNotes));
      }

      const titleTxt = formatMathForDisplay(s.title || '');
      const subTxt = formatMathForDisplay(s.subtitle || '');
      const kickerTxt = formatMathForDisplay(s.kicker || '').toUpperCase();
      const calloutTxt = formatMathForDisplay(s.callout || '');

      if (layout === 'title_slide' || layout === 'section_divider' || layout === 'closing_cta') {
        if (isLightDeck && imgData) {
          // Crisp White Editorial Split Hero (ZERO black box on white!)
          slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0.07, w: 0.12, h: H - 0.07, fill: { color: accHex }, line: { type: 'none' } });
          if (kickerTxt) slide.addText(kickerTxt, { x: 0.7, y: 1.65, w: 6.2, h: 0.36, fontFace: bodyFace, fontSize: 11, bold: true, charSpacing: 2.5, color: accHex });
          slide.addText(titleTxt, { x: 0.7, y: 2.12, w: 6.2, h: 2.05, fontFace: headFace, fontSize: fitFontSize(titleTxt, 38, 40, 24), bold: true, color: inkHex, valign: 'middle' });
          slide.addShape(pptx.ShapeType.rect, { x: 0.7, y: 4.28, w: 1.3, h: 0.06, fill: { color: accHex }, line: { type: 'none' } });
          if (subTxt) slide.addText(subTxt, { x: 0.7, y: 4.52, w: 6.2, h: 1.35, fontFace: bodyFace, fontSize: fitFontSize(subTxt, 16, 100, 12.5), color: mutedHex, valign: 'top' });
          slide.addShape(pptx.ShapeType.roundRect, { x: 7.25, y: 0.62, w: 5.52, h: 6.1, rectRadius: 0.1, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addImage({ data: imgData, x: 7.31, y: 0.68, w: 5.4, h: 5.98, sizing: { type: 'cover', w: 5.4, h: 5.98 } });
        } else {
          if (imgData) {
            slide.addImage({ data: imgData, x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H } });
            slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: H, fill: { color: '060A14', transparency: 24 }, line: { type: 'none' } });
            slide.addShape(pptx.ShapeType.roundRect, { x: 1.2, y: 1.45, w: W - 2.4, h: 4.55, rectRadius: 0.08, fill: { color: '080D1A', transparency: 38 }, line: { color: accHex, width: 1, transparency: 55 } });
          } else {
            slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.14, h: H, fill: { color: accHex }, line: { type: 'none' } });
          }
          const heroInk = imgData ? 'FFFFFF' : inkHex;
          const heroSub = imgData ? 'E2E8F0' : mutedHex;
          if (kickerTxt) slide.addText(kickerTxt, { x: 1.5, y: 1.85, w: W - 3.0, h: 0.42, fontFace: bodyFace, fontSize: 12, bold: true, charSpacing: 3, color: accHex, align: 'center' });
          slide.addText(titleTxt, { x: 1.45, y: 2.35, w: W - 2.9, h: 1.75, fontFace: headFace, fontSize: fitFontSize(titleTxt, 42, 42, 26), bold: true, color: heroInk, align: 'center', valign: 'middle' });
          slide.addShape(pptx.ShapeType.rect, { x: (W - 1.4) / 2, y: 4.18, w: 1.4, h: 0.06, fill: { color: accHex }, line: { type: 'none' } });
          if (subTxt) slide.addText(subTxt, { x: 1.65, y: 4.42, w: W - 3.3, h: 1.15, fontFace: bodyFace, fontSize: fitFontSize(subTxt, 18, 95, 13), color: heroSub, align: 'center', valign: 'top' });
        }
      } else if (layout === 'full_image_quote') {
        const qTxt = formatMathForDisplay(s.quote || s.title);
        const qAuth = formatMathForDisplay(s.quoteAuthor || s.subtitle || 'Key Insight');
        if (isLightDeck && imgData) {
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 0.85, w: 5.05, h: 5.75, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addImage({ data: imgData, x: 0.66, y: 0.91, w: 4.93, h: 5.63, sizing: { type: 'cover', w: 4.93, h: 5.63 } });
          slide.addShape(pptx.ShapeType.roundRect, { x: 5.95, y: 1.25, w: 6.78, h: 4.95, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: 5.95, y: 1.25, w: 0.11, h: 4.95, fill: { color: accHex }, line: { type: 'none' } });
          slide.addText(`“${qTxt}”`, { x: 6.32, y: 1.55, w: 6.18, h: 3.3, fontFace: 'Georgia', fontSize: fitFontSize(qTxt, 24, 110, 16), italic: true, bold: true, color: surfInkHex, valign: 'middle' });
          slide.addText(`— ${qAuth}`, { x: 6.32, y: 5.15, w: 6.18, h: 0.55, fontFace: bodyFace, fontSize: 14, bold: true, color: ensureReadableColor(accHex, surfHex, 3.8) });
        } else {
          if (imgData && !isLightDeck) {
            slide.addImage({ data: imgData, x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H } });
            slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: H, fill: { color: '060A14', transparency: 22 }, line: { type: 'none' } });
          }
          const darkOverlay = Boolean(imgData && !isLightDeck);
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.9, y: 1.55, w: W - 1.8, h: 4.35, rectRadius: 0.08, fill: { color: darkOverlay ? '080D1A' : surfHex, transparency: darkOverlay ? 32 : 0 }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: 1.55, w: 0.12, h: 4.35, fill: { color: accHex }, line: { type: 'none' } });
          slide.addText(`“${qTxt}”`, { x: 1.35, y: 1.85, w: W - 2.6, h: 2.85, fontFace: 'Georgia', fontSize: fitFontSize(qTxt, 28, 110, 18), italic: true, bold: true, color: darkOverlay ? 'FFFFFF' : surfInkHex, valign: 'middle' });
          slide.addText(`— ${qAuth}`, { x: 1.35, y: 4.9, w: W - 2.6, h: 0.55, fontFace: bodyFace, fontSize: 15, bold: true, color: darkOverlay ? accHex : ensureReadableColor(accHex, surfHex, 3.8) });
        }
      } else if (layout === 'photo_collage_trio') {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const captions = Array.isArray(s.photoCaptions) ? s.photoCaptions : (s.bullets || []);
        const gap = 0.26;
        const cw = (12.13 - gap * 2) / 3;
        [0, 1, 2].forEach(idx => {
          const cx = 0.6 + idx * (cw + gap);
          const colA = [accHex, accBHex, accCHex][idx % 3];
          slide.addShape(pptx.ShapeType.roundRect, { x: cx, y: 1.85, w: cw, h: 4.95, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          const pic = secImgs[idx] || (idx === 0 ? imgData : null);
          if (pic) {
            slide.addImage({ data: pic, x: cx + 0.04, y: 1.89, w: cw - 0.08, h: 3.15, sizing: { type: 'cover', w: cw - 0.08, h: 3.15 } });
          } else {
            slide.addShape(pptx.ShapeType.rect, { x: cx + 0.04, y: 1.89, w: cw - 0.08, h: 3.15, fill: { color: surfAltHex }, line: { type: 'none' } });
          }
          slide.addShape(pptx.ShapeType.rect, { x: cx, y: 5.06, w: cw, h: 0.06, fill: { color: colA }, line: { type: 'none' } });
          slide.addText(formatMathForDisplay(captions[idx] || `Visual Highlight ${idx + 1}`), { x: cx + 0.16, y: 5.2, w: cw - 0.32, h: 1.48, fontFace: bodyFace, fontSize: 12, bold: true, color: surfInkHex, valign: 'top' });
        });
      } else if (layout === 'stat_hero_split') {
        const hs = s.heroStat || { value: '3.4×', label: titleTxt, delta: '', context: subTxt };
        const leftW = imgData ? 6.45 : 12.13;
        if (imgData) {
          slide.addShape(pptx.ShapeType.roundRect, { x: 7.3, y: 0.52, w: 5.48, h: 6.25, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addImage({ data: imgData, x: 7.35, y: 0.57, w: 5.38, h: 6.15, sizing: { type: 'cover', w: 5.38, h: 6.15 } });
        }
        if (kickerTxt) slide.addText(kickerTxt, { x: 0.6, y: 0.45, w: leftW, h: 0.3, fontFace: bodyFace, fontSize: 10.5, bold: true, charSpacing: 2, color: accHex });
        slide.addText(titleTxt, { x: 0.6, y: 0.78, w: leftW, h: 0.9, fontFace: headFace, fontSize: fitFontSize(titleTxt, 26, 42, 18), bold: true, color: inkHex });
        slide.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 1.82, w: leftW, h: 2.55, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
        slide.addShape(pptx.ShapeType.rect, { x: 0.6, y: 1.82, w: 0.1, h: 2.55, fill: { color: accHex }, line: { type: 'none' } });
        slide.addText(formatMathForDisplay(hs.value || '—'), { x: 0.88, y: 1.98, w: leftW - 0.4, h: 1.05, fontFace: headFace, fontSize: fitFontSize(hs.value, 48, 10, 26), bold: true, color: ensureReadableColor(accHex, surfHex, 3.8) });
        slide.addText(formatMathForDisplay(hs.label || ''), { x: 0.88, y: 3.05, w: leftW - 0.4, h: 0.42, fontFace: bodyFace, fontSize: 14, bold: true, color: surfInkHex });
        if (hs.context) slide.addText(formatMathForDisplay(hs.context), { x: 0.88, y: 3.48, w: leftW - 0.4, h: 0.78, fontFace: bodyFace, fontSize: 11.5, color: surfMutedHex });
        const bList = (s.bullets || []).slice(0, 3);
        bList.forEach((b, bIdx) => {
          slide.addText(`• ${formatMathForDisplay(b)}`, { x: 0.6, y: 4.58 + bIdx * 0.7, w: leftW, h: 0.62, fontFace: bodyFace, fontSize: 12.5, color: mutedHex });
        });
      } else if (layout === 'process_chevron_flow' && Array.isArray(s.timeline) && s.timeline.length) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const cnt = Math.min(s.timeline.length, 5);
        const gap = 0.16;
        const cw = (12.13 - gap * (cnt - 1)) / cnt;
        const items = s.timeline.slice(0, cnt);
        const maxLen = Math.max(...items.map(t => String(t.title || '').length + String(t.detail || '').length));
        const cardH = Math.max(2.65, Math.min(3.85, 1.75 + (maxLen / 95) * 1.15));
        const blockH = 0.64 + 0.18 + cardH;
        const topY = 1.88 + Math.max(0, (4.85 - blockH) / 2);
        items.forEach((t, idx) => {
          const cx = 0.6 + idx * (cw + gap);
          const accent = [accHex, accBHex, accCHex, accHex, accBHex][idx % 5];
          const hdrTxt = ensureReadableColor('FFFFFF', accent, 4.5);
          const num = String(idx + 1).padStart(2, '0');
          const rawStep = formatMathForDisplay(t.step || '').trim();
          const chevLabel = !rawStep ? num : (new RegExp('^0?' + (idx + 1) + '\\b').test(rawStep) || /^(step|stage|phase)\s*0?\d+/i.test(rawStep) ? rawStep : `${num}  ${rawStep}`);
          slide.addShape(pptx.ShapeType.chevron || pptx.ShapeType.rect, { x: cx, y: topY, w: cw, h: 0.64, fill: { color: accent }, line: { type: 'none' } });
          slide.addText(chevLabel, { x: cx + 0.12, y: topY + 0.03, w: cw - 0.24, h: 0.58, fontFace: bodyFace, fontSize: 11, bold: true, color: hdrTxt, align: 'center', valign: 'middle' });
          const cardY = topY + 0.82;
          slide.addShape(pptx.ShapeType.roundRect, { x: cx, y: cardY, w: cw, h: cardH, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: cx, y: cardY, w: cw, h: 0.07, fill: { color: accent }, line: { type: 'none' } });
          slide.addText(formatMathForDisplay(t.title || ''), { x: cx + 0.16, y: cardY + 0.22, w: cw - 0.32, h: 0.78, fontFace: headFace, fontSize: 13.5, bold: true, color: surfInkHex, valign: 'top' });
          slide.addText(formatMathForDisplay(t.detail || ''), { x: cx + 0.16, y: cardY + 1.04, w: cw - 0.32, h: cardH - 1.22, fontFace: bodyFace, fontSize: 11.5, color: surfMutedHex, valign: 'top' });
        });
      } else if (layout === 'pros_cons_duel' && s.prosCons) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const cw = 5.9;
        const panels = [
          { x: 0.6, title: s.prosCons.leftTitle || 'Advantages', items: s.prosCons.leftItems || [], col: accCHex },
          { x: 6.83, title: s.prosCons.rightTitle || 'Risks & Trade-Offs', items: s.prosCons.rightItems || [], col: 'F87171' }
        ];
        panels.forEach(p => {
          slide.addShape(pptx.ShapeType.roundRect, { x: p.x, y: 1.85, w: cw, h: 4.95, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: p.x, y: 1.85, w: cw, h: 0.09, fill: { color: p.col }, line: { type: 'none' } });
          slide.addText(formatMathForDisplay(p.title), { x: p.x + 0.22, y: 2.08, w: cw - 0.44, h: 0.48, fontFace: headFace, fontSize: 16, bold: true, color: ensureReadableColor(p.col, surfHex, 3.8) });
          const items = p.items.slice(0, 5);
          const rH = Math.min(0.76, (4.0 - Math.max(0, items.length - 1) * 0.12) / Math.max(1, items.length));
          items.forEach((it, ii) => {
            const ry = 2.68 + ii * (rH + 0.12);
            slide.addShape(pptx.ShapeType.roundRect, { x: p.x + 0.2, y: ry, w: cw - 0.4, h: rH, rectRadius: 0.05, fill: { color: surfAltHex }, line: { type: 'none' } });
            slide.addShape(pptx.ShapeType.rect, { x: p.x + 0.2, y: ry, w: 0.07, h: rH, fill: { color: p.col }, line: { type: 'none' } });
            slide.addText(formatMathForDisplay(it), { x: p.x + 0.38, y: ry + 0.04, w: cw - 0.65, h: rH - 0.08, fontFace: bodyFace, fontSize: 12, color: surfInkHex, valign: 'middle' });
          });
        });
      } else if (layout === 'case_study_spotlight' && s.caseStudy) {
        const cs = s.caseStudy;
        if (imgData) {
          slide.addImage({ data: imgData, x: 0.6, y: 0.42, w: 12.13, h: 2.35, sizing: { type: 'cover', w: 12.13, h: 2.35 } });
          slide.addShape(pptx.ShapeType.rect, { x: 0.6, y: 0.42, w: 12.13, h: 2.35, fill: { color: '060A14', transparency: 32 }, line: { type: 'none' } });
        } else {
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 0.42, w: 12.13, h: 2.35, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
        }
        slide.addText(kickerTxt || 'CASE STUDY SPOTLIGHT', { x: 0.85, y: 0.62, w: 8.5, h: 0.3, fontFace: bodyFace, fontSize: 10.5, bold: true, charSpacing: 2, color: accHex });
        slide.addText(formatMathForDisplay(cs.entity || titleTxt), { x: 0.85, y: 0.98, w: 9.0, h: 1.5, fontFace: headFace, fontSize: 27, bold: true, color: imgData ? 'FFFFFF' : inkHex, valign: 'middle' });
        if (cs.impactMetric) {
          const badgeTxtCol = ensureReadableColor('FFFFFF', accCHex, 4.5);
          const mStr = formatMathForDisplay(cs.impactMetric);
          slide.addShape(pptx.ShapeType.roundRect, { x: 9.95, y: 1.1, w: 2.55, h: 0.96, rectRadius: 0.1, fill: { color: accCHex }, line: { type: 'none' } });
          slide.addText(mStr, { x: 10.05, y: 1.14, w: 2.35, h: 0.88, fontFace: headFace, fontSize: fitFontSize(mStr, 20, 12, 13), bold: true, color: badgeTxtCol, align: 'center', valign: 'middle' });
        }
        const cards = [
          { label: '01 CHALLENGE', body: cs.challenge, col: 'D97706' },
          { label: '02 STRATEGY', body: cs.strategy, col: accHex },
          { label: '03 MEASURED RESULT', body: cs.result, col: accCHex }
        ];
        const cw = 3.88;
        const maxCsLen = Math.max(...cards.map(cd => String(cd.body || '').length));
        const csCardH = Math.max(2.35, Math.min(3.55, 1.35 + (maxCsLen / 95) * 1.1));
        const csTopY = 3.0 + Math.max(0, (3.78 - csCardH) / 2);
        cards.forEach((cd, idx) => {
          const cx = 0.6 + idx * (cw + 0.245);
          slide.addShape(pptx.ShapeType.roundRect, { x: cx, y: csTopY, w: cw, h: csCardH, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: cx, y: csTopY, w: cw, h: 0.09, fill: { color: cd.col }, line: { type: 'none' } });
          slide.addText(cd.label, { x: cx + 0.2, y: csTopY + 0.24, w: cw - 0.4, h: 0.36, fontFace: bodyFace, fontSize: 10.5, bold: true, charSpacing: 1.5, color: ensureReadableColor(cd.col, surfHex, 3.8) });
          slide.addText(formatMathForDisplay(cd.body || ''), { x: cx + 0.2, y: csTopY + 0.68, w: cw - 0.4, h: csCardH - 0.86, fontFace: bodyFace, fontSize: 12.5, color: surfInkHex, valign: 'top' });
        });
      } else if (layout === 'swot_quadrant' && Array.isArray(s.quadrants) && s.quadrants.length) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const qCols = [accCHex, 'F87171', accHex, accBHex];
        const qw = 5.94;
        const qh = 2.36;
        s.quadrants.slice(0, 4).forEach((q, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const qx = 0.6 + col * (qw + 0.25);
          const qy = 1.85 + row * (qh + 0.22);
          const qc = qCols[idx % 4];
          slide.addShape(pptx.ShapeType.roundRect, { x: qx, y: qy, w: qw, h: qh, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: qx, y: qy, w: 0.09, h: qh, fill: { color: qc }, line: { type: 'none' } });
          slide.addText(`${formatMathForDisplay(q.heading)}  (${formatMathForDisplay(q.tag)})`, { x: qx + 0.22, y: qy + 0.14, w: qw - 0.36, h: 0.38, fontFace: headFace, fontSize: 14, bold: true, color: ensureReadableColor(qc, surfHex, 3.8) });
          const pts = (q.points || []).slice(0, 3).map(pt => `• ${formatMathForDisplay(pt)}`).join('\n');
          slide.addText(pts, { x: qx + 0.22, y: qy + 0.56, w: qw - 0.36, h: qh - 0.68, fontFace: bodyFace, fontSize: 11.5, color: surfInkHex, valign: 'top' });
        });
      } else if (layout === 'funnel_pyramid' && Array.isArray(s.funnel) && s.funnel.length) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const tiers = s.funnel.slice(0, 5);
        const cols = [accHex, accBHex, accCHex, 'F59E0B', 'F472B6'];
        const th = Math.min(1.05, (4.85 - (tiers.length - 1) * 0.14) / tiers.length);
        tiers.forEach((f, idx) => {
          const w = 12.13 * Math.max(0.54, 1 - idx * 0.11);
          const x = (W - w) / 2;
          const y = 1.88 + idx * (th + 0.14);
          const col = cols[idx % cols.length];
          slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h: th, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x, y, w: 0.1, h: th, fill: { color: col }, line: { type: 'none' } });
          slide.addText(`${idx + 1}. ${formatMathForDisplay(f.stage)}`, { x: x + 0.24, y: y + 0.08, w: w - 2.1, h: 0.36, fontFace: headFace, fontSize: 14, bold: true, color: surfInkHex });
          slide.addText(formatMathForDisplay(f.detail || ''), { x: x + 0.24, y: y + 0.44, w: w - 2.1, h: th - 0.5, fontFace: bodyFace, fontSize: 11.5, color: surfMutedHex });
          if (f.metric) slide.addText(formatMathForDisplay(f.metric), { x: x + w - 1.8, y: y + 0.1, w: 1.6, h: th - 0.2, fontFace: headFace, fontSize: 18, bold: true, color: ensureReadableColor(col, surfHex, 3.8), align: 'right', valign: 'middle' });
        });
      } else if (layout === 'architectural_layers' && Array.isArray(s.layers) && s.layers.length) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const layers = s.layers.slice(0, 5);
        const cols = [accHex, accBHex, accCHex, 'F59E0B', '60A5FA'];
        const lh = Math.min(1.12, (4.85 - (layers.length - 1) * 0.14) / layers.length);
        layers.forEach((l, idx) => {
          const y = 1.88 + idx * (lh + 0.14);
          const col = cols[idx % cols.length];
          slide.addShape(pptx.ShapeType.roundRect, { x: 0.6, y, w: 12.13, h: lh, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: 0.6, y, w: 3.1, h: lh, fill: { color: surfAltHex }, line: { type: 'none' } });
          slide.addShape(pptx.ShapeType.rect, { x: 3.68, y, w: 0.06, h: lh, fill: { color: col }, line: { type: 'none' } });
          slide.addText(`${formatMathForDisplay(l.tier).toUpperCase()}\n${formatMathForDisplay(l.title)}`, { x: 0.78, y: y + 0.08, w: 2.8, h: lh - 0.16, fontFace: headFace, fontSize: 12.5, bold: true, color: surfInkHex, valign: 'middle' });
          const compStr = (l.components || []).map(formatMathForDisplay).join('  •  ');
          slide.addText(`${compStr}${l.detail ? '\n' + formatMathForDisplay(l.detail) : ''}`, { x: 3.92, y: y + 0.08, w: 8.65, h: lh - 0.16, fontFace: bodyFace, fontSize: 11.5, color: surfMutedHex, valign: 'middle' });
        });
      } else if (layout === 'split_image_text' || layout === 'split_text_image') {
        const imgRight = layout === 'split_image_text';
        const textW = imgData ? 6.45 : 12.1;
        const textX = imgData ? (imgRight ? 0.6 : 6.28) : 0.6;
        const imgX = imgRight ? 7.35 : 0.55;
        if (imgData) {
          slide.addShape(pptx.ShapeType.roundRect, { x: imgX - 0.05, y: 0.52, w: 5.48, h: 6.25, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addImage({ data: imgData, x: imgX, y: 0.57, w: 5.38, h: 6.15, sizing: { type: 'cover', w: 5.38, h: 6.15 } });
        }
        if (kickerTxt) slide.addText(kickerTxt, { x: textX, y: 0.48, w: textW, h: 0.32, fontFace: bodyFace, fontSize: 10.5, bold: true, charSpacing: 2, color: accHex });
        slide.addText(titleTxt, { x: textX, y: 0.82, w: textW, h: 0.95, fontFace: headFace, fontSize: fitFontSize(titleTxt, 27, 42, 18), bold: true, color: inkHex, valign: 'top' });
        if (subTxt) slide.addText(subTxt, { x: textX, y: 1.78, w: textW, h: 0.58, fontFace: bodyFace, fontSize: 13, color: mutedHex, valign: 'top' });
        const bullets = Array.isArray(s.bullets) ? s.bullets.slice(0, 5) : [];
        if (bullets.length) {
          const startY = subTxt ? 2.48 : 2.0;
          const availH = calloutTxt ? 3.55 : 4.2;
          const rowH = Math.min(0.86, (availH - (bullets.length - 1) * 0.12) / bullets.length);
          bullets.forEach((b, bIdx) => {
            const ry = startY + bIdx * (rowH + 0.12);
            const accent = bIdx % 2 === 0 ? accHex : accBHex;
            slide.addShape(pptx.ShapeType.roundRect, { x: textX, y: ry, w: textW, h: rowH, rectRadius: 0.06, fill: { color: surfHex }, line: { color: borderCol, width: 0.75 } });
            slide.addShape(pptx.ShapeType.rect, { x: textX, y: ry, w: 0.07, h: rowH, fill: { color: accent }, line: { type: 'none' } });
            const bTxt = formatMathForDisplay(b);
            slide.addText(bTxt, { x: textX + 0.2, y: ry + 0.05, w: textW - 0.32, h: rowH - 0.1, fontFace: bodyFace, fontSize: fitFontSize(bTxt, 13.5, 95, 10.5), color: surfInkHex, valign: 'middle' });
          });
        }
        if (calloutTxt) {
          slide.addShape(pptx.ShapeType.roundRect, { x: textX, y: 6.18, w: textW, h: 0.58, rectRadius: 0.06, fill: { color: surfAltHex }, line: { color: accHex, width: 1 } });
          slide.addText(calloutTxt, { x: textX + 0.16, y: 6.22, w: textW - 0.32, h: 0.5, fontFace: bodyFace, fontSize: 11.5, bold: true, color: ensureReadableColor(accHex, surfAltHex, 3.8), valign: 'middle' });
        }
      } else if (layout === 'kpi_spotlight' && Array.isArray(s.metrics) && s.metrics.length) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const count = Math.min(s.metrics.length, 4);
        const gap = 0.26;
        const cardW = (12.13 - gap * (count - 1)) / count;
        const kItems = s.metrics.slice(0, count);
        const maxNoteLen = Math.max(...kItems.map(m => String(m.note || '').length));
        const kCardH = Math.max(3.35, Math.min(4.35, 2.75 + (maxNoteLen / 90) * 1.0));
        const kTopY = 1.92 + Math.max(0, (4.65 - kCardH) / 2);
        kItems.forEach((m, idx) => {
          const cx = 0.6 + idx * (cardW + gap);
          const accent = [accHex, accBHex, accCHex, accHex][idx % 4];
          const valTxt = formatMathForDisplay(m.value || '—');
          slide.addShape(pptx.ShapeType.roundRect, { x: cx, y: kTopY, w: cardW, h: kCardH, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: cx, y: kTopY, w: cardW, h: 0.09, fill: { color: accent }, line: { type: 'none' } });
          slide.addText(formatMathForDisplay(m.label || '').toUpperCase(), { x: cx + 0.22, y: kTopY + 0.26, w: cardW - 0.44, h: 0.46, fontFace: bodyFace, fontSize: 10.5, bold: true, charSpacing: 1.5, color: surfMutedHex });
          slide.addText(valTxt, { x: cx + 0.22, y: kTopY + 0.78, w: cardW - 0.44, h: 1.1, fontFace: headFace, fontSize: fitFontSize(valTxt, 32, 11, 20), bold: true, color: ensureReadableColor(accent, surfHex, 3.8), valign: 'middle' });
          if (m.delta) {
            slide.addShape(pptx.ShapeType.roundRect, { x: cx + 0.22, y: kTopY + 1.98, w: Math.min(cardW - 0.44, 2.3), h: 0.36, rectRadius: 0.18, fill: { color: surfAltHex }, line: { color: accent, width: 0.75 } });
            slide.addText(formatMathForDisplay(m.delta), { x: cx + 0.28, y: kTopY + 2.0, w: Math.min(cardW - 0.56, 2.18), h: 0.32, fontFace: bodyFace, fontSize: 10.5, bold: true, color: ensureReadableColor(accent, surfAltHex, 3.8), valign: 'middle' });
          }
          if (m.note) slide.addText(formatMathForDisplay(m.note), { x: cx + 0.22, y: kTopY + (m.delta ? 2.48 : 2.05), w: cardW - 0.44, h: kCardH - (m.delta ? 2.66 : 2.22), fontFace: bodyFace, fontSize: 12, color: surfMutedHex, valign: 'top' });
        });
      } else if (layout === 'comparison_matrix' && s.table && Array.isArray(s.table.headers)) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const hdrTextHex = ensureReadableColor('080D1A', accHex, 4.5);
        const rows = [
          s.table.headers.map(h => ({ text: formatMathForDisplay(h), options: { bold: true, fill: { color: accHex }, color: hdrTextHex, fontFace: bodyFace, fontSize: 12.5, margin: [6, 10, 6, 10] } })),
          ...(s.table.rows || []).slice(0, 6).map((r, rIdx) => {
            const rowBg = rIdx % 2 === 1 ? surfAltHex : surfHex;
            return (Array.isArray(r) ? r : [r]).map((cell, ci) => ({
              text: formatMathForDisplay(cell),
              options: { fill: { color: rowBg }, color: ci === 0 ? ensureReadableColor(inkHex, rowBg, 6.0) : ensureReadableColor(mutedHex, rowBg, 4.8), bold: ci === 0, fontFace: bodyFace, fontSize: 11.5, margin: [6, 10, 6, 10] }
            }));
          })
        ];
        slide.addTable(rows, { x: 0.6, y: 1.82, w: 12.13, h: 4.95, border: { pt: 0.6, color: borderCol }, valign: 'middle' });
      } else if (layout === 'data_chart' && s.chart && Array.isArray(s.chart.labels)) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const cBullets = Array.isArray(s.bullets) ? s.bullets.slice(0, 4) : [];
        const insightTxt = formatMathForDisplay(s.chart.insightCallout || '');
        const sideItems = [
          ...(insightTxt ? [{ text: insightTxt, isInsight: true }] : []),
          ...cBullets.map(b => ({ text: formatMathForDisplay(b), isInsight: false }))
        ];
        const hasSide = sideItems.length > 0;
        const chartBoxW = hasSide ? 7.55 : 12.13;
        const chartInnerW = hasSide ? 7.2 : 11.73;
        slide.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 1.82, w: chartBoxW, h: 5.0, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
        const ct = s.chart.type === 'line' ? pptx.ChartType.line
          : s.chart.type === 'area' ? (pptx.ChartType.area || pptx.ChartType.line)
          : s.chart.type === 'doughnut' ? pptx.ChartType.doughnut
          : s.chart.type === 'radar' ? (pptx.ChartType.radar || pptx.ChartType.bar)
          : pptx.ChartType.bar;
        const cLen = Math.min(s.chart.labels.length, Array.isArray(s.chart.values) ? s.chart.values.length : 0, 8);
        const safeLabels = s.chart.labels.slice(0, cLen).map(l => {
          const t = formatMathForDisplay(l);
          const maxLine = hasSide ? 15 : 22;
          if (t.length <= maxLine) return t;
          const words = t.split(/\s+/);
          let line1 = '', line2 = '';
          for (const w of words) {
            if (!line1) line1 = w;
            else if ((line1 + ' ' + w).length <= maxLine) line1 += ' ' + w;
            else line2 = line2 ? (line2 + ' ' + w) : w;
          }
          if (!line2) return t.slice(0, maxLine);
          return `${line1}\n${line2.length > maxLine ? line2.slice(0, maxLine - 1).trim() + '…' : line2}`;
        });
        const safeVals = (s.chart.values || []).slice(0, cLen).map(v => (Number.isFinite(Number(v)) ? Number(v) : 0));
        const showVals = s.chart.type === 'bar' || s.chart.type === 'horizontal_bar' || s.chart.type === 'doughnut';
        slide.addChart(ct, [{ name: formatMathForDisplay(s.chart.seriesName || 'Value'), labels: safeLabels, values: safeVals }], {
          x: 0.78, y: 1.98, w: chartInnerW, h: 4.68,
          barDir: s.chart.type === 'horizontal_bar' ? 'bar' : 'col',
          chartColors: [accHex, accBHex, accCHex, 'D97706', '7C3AED'],
          showLegend: true, legendPos: 'b', legendColor: surfInkHex,
          showValue: showVals, dataLabelColor: surfInkHex, dataLabelFontSize: 9.5,
          catAxisLabelColor: surfInkHex, catAxisLabelFontSize: 9.5,
          valAxisLabelColor: surfMutedHex, valAxisLabelFontSize: 9.5,
          valGridLine: { color: borderCol, style: 'dash' }
        });
        if (hasSide) {
          const rH = Math.min(1.12, (5.0 - (sideItems.length - 1) * 0.14) / sideItems.length);
          const totalH = sideItems.length * rH + (sideItems.length - 1) * 0.14;
          const startY = 1.82 + Math.max(0, (5.0 - totalH) / 2);
          sideItems.forEach((it, bIdx) => {
            const ry = startY + bIdx * (rH + 0.14);
            const accent = it.isInsight ? accHex : (bIdx % 2 === 0 ? accHex : accBHex);
            slide.addShape(pptx.ShapeType.roundRect, { x: 8.4, y: ry, w: 4.33, h: rH, rectRadius: 0.06, fill: { color: it.isInsight ? surfAltHex : surfHex }, line: { color: it.isInsight ? accHex : borderCol, width: 0.75 } });
            slide.addShape(pptx.ShapeType.rect, { x: 8.4, y: ry, w: 0.07, h: rH, fill: { color: accent }, line: { type: 'none' } });
            slide.addText(it.text, { x: 8.6, y: ry + 0.06, w: 4.02, h: rH - 0.12, fontFace: bodyFace, fontSize: it.isInsight ? 11.5 : 12, bold: it.isInsight, color: surfInkHex, valign: 'middle' });
          });
        }
      } else if (layout === 'timeline_roadmap' && Array.isArray(s.timeline) && s.timeline.length) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const cnt = Math.min(s.timeline.length, 5);
        const gap = 0.22;
        const cw = (12.13 - gap * (cnt - 1)) / cnt;
        slide.addShape(pptx.ShapeType.rect, { x: 0.9, y: 2.22, w: 11.53, h: 0.04, fill: { color: accHex }, line: { type: 'none' } });
        s.timeline.slice(0, cnt).forEach((t, idx) => {
          const cx = 0.6 + idx * (cw + gap);
          const accent = [accHex, accBHex, accCHex][idx % 3];
          slide.addShape(pptx.ShapeType.ellipse, { x: cx + (cw - 0.52) / 2, y: 1.98, w: 0.52, h: 0.52, fill: { color: accent }, line: { color: bgHex, width: 2 } });
          slide.addText(String(idx + 1), { x: cx + (cw - 0.52) / 2, y: 1.98, w: 0.52, h: 0.52, fontFace: bodyFace, fontSize: 13, bold: true, color: ensureReadableColor('FFFFFF', accent, 4.5), align: 'center', valign: 'middle' });
          slide.addShape(pptx.ShapeType.roundRect, { x: cx, y: 2.7, w: cw, h: 4.05, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: cx, y: 2.7, w: cw, h: 0.07, fill: { color: accent }, line: { type: 'none' } });
          slide.addText(formatMathForDisplay(t.step || `Phase ${idx + 1}`).toUpperCase(), { x: cx + 0.18, y: 2.92, w: cw - 0.36, h: 0.34, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 1.5, color: ensureReadableColor(accent, surfHex, 3.8) });
          slide.addText(formatMathForDisplay(t.title || ''), { x: cx + 0.18, y: 3.3, w: cw - 0.36, h: 0.82, fontFace: headFace, fontSize: 14, bold: true, color: surfInkHex, valign: 'top' });
          slide.addText(formatMathForDisplay(t.detail || ''), { x: cx + 0.18, y: 4.18, w: cw - 0.36, h: 2.35, fontFace: bodyFace, fontSize: 11.5, color: surfMutedHex, valign: 'top' });
        });
      } else if (layout === 'bento_grid' && Array.isArray(s.columns) && s.columns.length) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const cnt = Math.min(s.columns.length, 4);
        const gap = 0.24;
        const cw = (12.13 - gap * (cnt - 1)) / cnt;
        const cols = s.columns.slice(0, cnt);
        const bodies = cols.map(c => [c.body, ...(Array.isArray(c.points) ? c.points.map(pt => '• ' + pt) : [])].filter(Boolean).map(formatMathForDisplay).join('\n\n'));
        const maxChars = Math.max(...bodies.map(b => b.length));
        const bCardH = Math.max(3.1, Math.min(4.75, 2.05 + (maxChars / 110) * 1.15));
        const bTopY = 1.88 + Math.max(0, (4.88 - bCardH) / 2);
        cols.forEach((c, idx) => {
          const cx = 0.6 + idx * (cw + gap);
          const accent = [accHex, accBHex, accCHex, accHex][idx % 4];
          slide.addShape(pptx.ShapeType.roundRect, { x: cx, y: bTopY, w: cw, h: bCardH, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
          slide.addShape(pptx.ShapeType.rect, { x: cx, y: bTopY, w: cw, h: 0.08, fill: { color: accent }, line: { type: 'none' } });
          if (c.tag) slide.addText(formatMathForDisplay(c.tag).toUpperCase(), { x: cx + 0.2, y: bTopY + 0.24, w: cw - 0.4, h: 0.32, fontFace: bodyFace, fontSize: 10, bold: true, charSpacing: 1.5, color: ensureReadableColor(accent, surfHex, 3.8) });
          slide.addText(formatMathForDisplay(c.heading || ''), { x: cx + 0.2, y: bTopY + 0.6, w: cw - 0.4, h: 0.78, fontFace: headFace, fontSize: 15, bold: true, color: surfInkHex, valign: 'top' });
          slide.addText(bodies[idx], { x: cx + 0.2, y: bTopY + 1.44, w: cw - 0.4, h: bCardH - 1.62, fontFace: bodyFace, fontSize: 12, color: surfMutedHex, valign: 'top' });
        });
      } else if (layout === 'flywheel_hub' && s.flywheel && Array.isArray(s.flywheel.nodes) && s.flywheel.nodes.length) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const nodes = s.flywheel.nodes.slice(0, 6);
        slide.addShape(pptx.ShapeType.ellipse, { x: 5.55, y: 3.15, w: 2.25, h: 2.25, fill: { color: accHex }, line: { color: accBHex, width: 2 } });
        slide.addText(formatMathForDisplay(s.flywheel.core || titleTxt), { x: 5.65, y: 3.45, w: 2.05, h: 1.65, fontFace: headFace, fontSize: 13, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
        nodes.forEach((nd, idx) => {
          const ang = (-Math.PI / 2) + (idx * 2 * Math.PI / nodes.length);
          const nx = 6.67 + 4.35 * Math.cos(ang) - 1.55;
          const ny = 4.28 + 2.05 * Math.sin(ang) - 0.52;
          slide.addShape(pptx.ShapeType.roundRect, { x: Math.max(0.4, Math.min(9.8, nx)), y: Math.max(1.85, Math.min(5.85, ny)), w: 3.1, h: 1.05, rectRadius: 0.08, fill: { color: surfHex }, line: { color: [accHex, accBHex, accCHex][idx % 3], width: 1.5 } });
          slide.addText(formatMathForDisplay(nd.label || ''), { x: Math.max(0.5, Math.min(9.9, nx + 0.12)), y: Math.max(1.9, Math.min(5.9, ny + 0.06)), w: 2.86, h: 0.34, fontFace: headFace, fontSize: 11.5, bold: true, color: surfInkHex });
          slide.addText(formatMathForDisplay(nd.detail || ''), { x: Math.max(0.5, Math.min(9.9, nx + 0.12)), y: Math.max(2.24, Math.min(6.24, ny + 0.4)), w: 2.86, h: 0.58, fontFace: bodyFace, fontSize: 9.8, color: surfMutedHex });
        });
      } else if (layout === 'plotted_quadrant' && s.plottedQuadrant && Array.isArray(s.plottedQuadrant.points)) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const pq = s.plottedQuadrant;
        const ql = Array.isArray(pq.quadrantLabels) && pq.quadrantLabels.length === 4 ? pq.quadrantLabels : ['Emerging', 'Leaders', 'Niche', 'Scalers'];
        const bx = 0.95, by = 1.88, bw = 11.45, bh = 4.62;
        slide.addShape(pptx.ShapeType.roundRect, { x: bx, y: by, w: bw, h: bh, rectRadius: 0.08, fill: { color: surfHex }, line: { color: borderCol, width: 1 } });
        slide.addShape(pptx.ShapeType.rect, { x: bx + bw / 2, y: by, w: 0.02, h: bh, fill: { color: borderCol }, line: { type: 'none' } });
        slide.addShape(pptx.ShapeType.rect, { x: bx, y: by + bh / 2, w: bw, h: 0.02, fill: { color: borderCol }, line: { type: 'none' } });
        // Quadrant corner labels
        slide.addText(formatMathForDisplay(ql[0]).toUpperCase(), { x: bx + 0.18, y: by + 0.12, w: 3.2, h: 0.28, fontFace: bodyFace, fontSize: 9, bold: true, charSpacing: 1, color: surfMutedHex });
        slide.addText(formatMathForDisplay(ql[1]).toUpperCase(), { x: bx + bw - 3.38, y: by + 0.12, w: 3.2, h: 0.28, fontFace: bodyFace, fontSize: 9, bold: true, charSpacing: 1, color: ensureReadableColor(accHex, surfHex, 3.8), align: 'right' });
        slide.addText(formatMathForDisplay(ql[2]).toUpperCase(), { x: bx + 0.18, y: by + bh - 0.38, w: 3.2, h: 0.28, fontFace: bodyFace, fontSize: 9, bold: true, charSpacing: 1, color: surfMutedHex });
        slide.addText(formatMathForDisplay(ql[3]).toUpperCase(), { x: bx + bw - 3.38, y: by + bh - 0.38, w: 3.2, h: 0.28, fontFace: bodyFace, fontSize: 9, bold: true, charSpacing: 1, color: surfMutedHex, align: 'right' });
        // Axis labels
        slide.addText(formatMathForDisplay(pq.xAxisLabel || 'Execution Maturity →'), { x: bx, y: by + bh + 0.06, w: bw, h: 0.26, fontFace: bodyFace, fontSize: 9.5, bold: true, color: mutedHex, align: 'center' });
        slide.addText(formatMathForDisplay(pq.yAxisLabel || 'Strategic Impact →'), { x: 0.05, y: by + bh / 2 - 0.18, w: 1.5, h: 0.36, fontFace: bodyFace, fontSize: 9, bold: true, color: mutedHex, align: 'center', rotate: 270 });
        pq.points.slice(0, 10).forEach(pt => {
          const px = bx + (Math.max(10, Math.min(90, Number(pt.x) || 50)) / 100) * bw;
          const py = by + bh - (Math.max(12, Math.min(88, Number(pt.y) || 50)) / 100) * bh;
          slide.addShape(pptx.ShapeType.ellipse, { x: px - 0.11, y: py - 0.11, w: 0.22, h: 0.22, fill: { color: pt.highlight ? accHex : accBHex }, line: { color: surfHex, width: 1.5 } });
          slide.addText(formatMathForDisplay(pt.label || ''), { x: Math.max(bx + 0.1, Math.min(bx + bw - 1.9, px - 0.9)), y: py + 0.14, w: 1.8, h: 0.28, fontFace: bodyFace, fontSize: 9.5, bold: Boolean(pt.highlight), color: surfInkHex, align: 'center' });
        });
      } else if (layout === 'waterfall_bridge' && s.waterfall && Array.isArray(s.waterfall.steps)) {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const steps = s.waterfall.steps.slice(0, 7);
        const unit = s.waterfall.unit || '';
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
        const areaX = 0.85, areaY = 2.0, areaW = 11.6, areaH = 4.35;
        const colW = areaW / bars.length;
        bars.forEach((br, idx) => {
          const bH = Math.max(0.22, ((br.hi - br.lo) / sp) * (areaH - 0.55));
          const bY = areaY + (areaH - 0.55) - ((br.hi - minV) / sp) * (areaH - 0.55);
          const col = br.isT ? accHex : (br.v >= 0 ? '059669' : 'DC2626');
          const bx = areaX + idx * colW + colW * 0.18;
          const bw = colW * 0.64;
          slide.addShape(pptx.ShapeType.roundRect, { x: bx, y: bY, w: bw, h: bH, rectRadius: 0.05, fill: { color: col }, line: { type: 'none' } });
          slide.addText(`${!br.isT && br.v > 0 ? '+' : ''}${formatCompactTick(br.v)}${unit}`, { x: bx - 0.1, y: bY - 0.28, w: bw + 0.2, h: 0.26, fontFace: bodyFace, fontSize: 10, bold: true, color: surfInkHex, align: 'center' });
          slide.addText(formatMathForDisplay(br.label || ''), { x: areaX + idx * colW, y: areaY + areaH - 0.42, w: colW, h: 0.4, fontFace: bodyFace, fontSize: 9.5, color: surfMutedHex, align: 'center' });
        });
      } else {
        drawHeader(slide, kickerTxt, titleTxt, subTxt);
        const fallbackBullets = Array.isArray(s.bullets) && s.bullets.length
          ? s.bullets.slice(0, 6)
          : [subTxt || formatMathForDisplay(s.speakerNotes || '')].filter(Boolean);
        if (fallbackBullets.length) {
          const rH = Math.min(0.84, (4.7 - (fallbackBullets.length - 1) * 0.14) / fallbackBullets.length);
          const totalH = fallbackBullets.length * rH + (fallbackBullets.length - 1) * 0.14;
          const startY = 1.95 + Math.max(0, (4.7 - totalH) / 2);
          fallbackBullets.forEach((b, bIdx) => {
            const ry = startY + bIdx * (rH + 0.14);
            const accent = bIdx % 2 === 0 ? accHex : accBHex;
            slide.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: ry, w: 12.13, h: rH, rectRadius: 0.06, fill: { color: surfHex }, line: { color: borderCol, width: 0.75 } });
            slide.addShape(pptx.ShapeType.rect, { x: 0.6, y: ry, w: 0.08, h: rH, fill: { color: accent }, line: { type: 'none' } });
            slide.addText(formatMathForDisplay(b), { x: 0.85, y: ry + 0.04, w: 11.7, h: rH - 0.08, fontFace: bodyFace, fontSize: 13.5, color: surfInkHex, valign: 'middle' });
          });
        }
      }

      const footerCol = isFullPhoto ? 'CBD5E1' : mutedHex;
      const provText = s.dataProvenanceLabel ? formatMathForDisplay(s.dataProvenanceLabel) : '';
      const creditText = s.imageAttribution ? 'Photo: ' + formatMathForDisplay(s.imageAttribution) : '';
      const footerLeft = provText || creditText;
      const pageNum = `${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
      slide.addText(
        footerLeft ? `${footerLeft}   •   ${pageNum}` : pageNum,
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
  const payload = sanitizeDeckForExport(typeof raw === 'string' ? JSON.parse(raw) : raw);
  const slides = Array.isArray(payload.slides) ? payload.slides : [];
  const safeFileName = String(payload.metadata?.title || 'ArixAI_Presentation')
    .replace(/[^a-zA-Z0-9_\-\s]/g, '').trim().replace(/\s+/g, '_').slice(0, 64) || 'ArixAI_Presentation';

  const setProgress = (msg) => {
    if (typeof onProgress === 'function') onProgress(msg);
  };

  setProgress('Preparing your presentation...');
  notify('Preparing PowerPoint download...');

  const imageMap = new Map();
  const secondaryImageMap = new Map();

  try {
    const PptxCtor = window.PptxGenJS || window.pptxgen;
    const imgSlides = slides.filter(s => Boolean(s.imageUrl) || (Array.isArray(s.secondaryImages) && s.secondaryImages.length));
    if (imgSlides.length) {
      setProgress('Embedding slide visuals...');
      await Promise.all(imgSlides.map(async (s) => {
        if (s.imageUrl) {
          const fbUrls = Array.isArray(s.imageCandidates) ? s.imageCandidates.map(c => c?.url).filter(Boolean) : [];
          const uri = await hydrateImageForPptx(s.imageUrl, getTargetAspectForLayout(s.layout, false), fbUrls);
          if (uri) imageMap.set(s.slideNumber, uri);
        }
        if (Array.isArray(s.secondaryImages) && s.secondaryImages.length) {
          const secAspect = getTargetAspectForLayout(s.layout, true);
          const list = await Promise.all(s.secondaryImages.slice(0, 3).map(im => hydrateImageForPptx(im?.url, secAspect)));
          secondaryImageMap.set(s.slideNumber, list);
        }
      }));
    }

    if (typeof PptxCtor !== 'function') {
      await triggerServerFailsafePptx(payload, safeFileName, setProgress, imageMap, secondaryImageMap);
      setProgress('PowerPoint downloaded!');
      notify('Presentation downloaded!');
      return;
    }

    const pptx = new PptxCtor();
    setProgress('Building your PowerPoint file...');
    const warnings = buildPptxSlidesWithPptxGen(pptx, payload, imageMap, secondaryImageMap);

    setProgress('Finalizing download...');
    await pptx.writeFile({ fileName: `${safeFileName}.pptx` });
    setProgress('PowerPoint downloaded!');
    notify('Presentation downloaded!');
  } catch (err) {
    console.warn('[ArixPPTStudio] Primary browser PPTX failed, invoking server failsafe:', err);
    try {
      await triggerServerFailsafePptx(payload, safeFileName, setProgress, imageMap, secondaryImageMap);
      setProgress('PowerPoint downloaded!');
      notify('Presentation downloaded!');
    } catch (fallbackErr) {
      console.error('[ArixPPTStudio] Failsafe PPTX failed, triggering Tier-3 Offline 16:9 HTML:', fallbackErr);
      try {
        exportStandaloneHtml(payload);
        setProgress('Offline Failsafe: Downloaded Interactive 16:9 HTML Presentation (Print to PDF supported).');
        notify('Downloaded Offline 16:9 Presentation!');
      } catch {
        setProgress('Export failed. Please retry.');
        notify('PPTX Export Failed');
      }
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
  <link rel="stylesheet" href="${PREMIUM_GOOGLE_FONTS_URL}"><script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"><\/script>
  <style>
    *{box-sizing:border-box} body{margin:0;background:#070b14;color:#f8fafc;font-family:Inter,system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;gap:28px;padding:28px 20px 64px;}
    .deck-nav{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);background:rgba(15,23,42,0.92);border:1px solid rgba(148,163,184,0.28);padding:7px 14px;border-radius:999px;display:flex;align-items:center;gap:12px;font-size:12px;z-index:99;backdrop-filter:blur(8px);}
    .deck-nav button{background:#1e293b;color:#f8fafc;border:1px solid rgba(148,163,184,0.3);border-radius:999px;padding:4px 12px;cursor:pointer;font-weight:700;}
    .slide-page{width:min(1140px,95vw);aspect-ratio:16/9;border-radius:14px;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.5);}
    @media print { .deck-nav{display:none!important;} @page { size: 13.333in 7.5in landscape; margin: 0; } body{padding:0;gap:0;background:#000;} .slide-page{width:13.333in;height:7.5in;border-radius:0;box-shadow:none;page-break-after:always;} }
  </style></head><body>${slidesMarkup}
  <div class="deck-nav"><button onclick="go(-1)">← Prev</button><span id="ctr">1 / ${slides.length}</span><button onclick="go(1)">Next →</button><button onclick="window.print()">16:9 PDF</button></div>
  <script>
    var pages = Array.from(document.querySelectorAll('.slide-page')); var cur = 0;
    function go(d){ cur = Math.max(0, Math.min(pages.length-1, cur+d)); pages[cur].scrollIntoView({behavior:'smooth',block:'center'}); document.getElementById('ctr').textContent=(cur+1)+' / '+pages.length; }
    document.addEventListener('keydown', function(e){ if(e.key==='ArrowRight'||e.key===' ') go(1); else if(e.key==='ArrowLeft') go(-1); });
    if(window.Chart){ document.querySelectorAll('canvas[data-axppt-chart]').forEach(function(cv){ try{ var s=JSON.parse(cv.getAttribute('data-axppt-chart')||'{}'); var a=cv.getAttribute('data-axppt-color')||'#38BDF8'; var i=cv.getAttribute('data-axppt-ink')||'#F8FAFC'; new Chart(cv.getContext('2d'),{type:s.type==='horizontal_bar'?'bar':(s.type==='area'?'line':(s.type||'bar')),data:{labels:s.labels||[],datasets:[{label:s.seriesName||'Value',data:s.values||[],backgroundColor:a+'D9',borderColor:a,borderWidth:2}]},options:{indexAxis:s.type==='horizontal_bar'?'y':'x',responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:i}}}}}); }catch(e){} }); }
  <\/script></body></html>`;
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
  <link rel="stylesheet" href="${PREMIUM_GOOGLE_FONTS_URL}"><style>*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;} @page{size:13.333in 7.5in landscape;margin:0;} body{margin:0;background:#000;font-family:Inter,system-ui,sans-serif;} .slide-page{width:13.333in;height:7.5in;overflow:hidden;page-break-after:always;}</style>
  </head><body>${slidesMarkup}<script>window.onload=function(){setTimeout(function(){window.print();},450);};<\/script></body></html>`);
  win.document.close();
}

// ============================================================================
// INTERACTIVE LIVE SLIDE STUDIO CONTROLLER — V9
// ============================================================================

// ============================================================================
// ARIX PRESENTATION STUDIO V16.0 — 16 NEW EXECUTIVE & INTERCONNECT FEATURES
// ============================================================================
export const PPT_V16_FEATURES_CATALOG = Object.freeze([
  'Deck-Wide Find & Replace Across All Slides and Notes',
  'Saved Brand Kit Manager (Custom Colors, Fonts & Footer Watermark)',
  'One-Click Executive Tone & Clarity Polish Presets',
  'Printable Executive Handout & Speaker Script Exporter',
  'Per-Slide Speaking Time & Cumulative Pacing Estimator',
  'Presenter Teleprompter & Live Elapsed Timer Mode',
  'Slide Word-Density & Scannability Guard with One-Click Trim',
  'Auto-Generate Executive Agenda & Key Takeaways Slides',
  'Structured Slide Template Library (KPI, Strategy, Roadmap, Matrix, Quote)',
  'Export Complete Presentation Outline to Clean Markdown (.md)',
  'Export & Import Portable Deck Snapshots (.json)',
  'One-Click Presentation to Study Studio Pack Handoff',
  'One-Click Presentation to Audio Podcast Briefing Handoff',
  'One-Click Presentation to Interactive Web App Handoff',
  'One-Click Presentation to Workspace Agent Research Expansion',
  'One-Click Presentation to Knowledge Vault & Visual Brain Map Handoff'
]);

const BRAND_KITS_STORAGE_KEY = 'arix_ppt_brand_kits_v16';

export const SLIDE_TEMPLATE_LIBRARY = Object.freeze([
  { id: 'exec_summary', name: 'Executive Summary', layout: 'split_image_text', kicker: 'EXECUTIVE SUMMARY', title: 'Key Strategic Conclusions', subtitle: 'High-level overview and immediate priorities', bullets: ['Primary finding supported by verified evidence', 'Quantified operational or financial impact', 'Recommended immediate next step and owner'] },
  { id: 'kpi_scorecard', name: 'KPI Scorecard', layout: 'stat_hero_split', kicker: 'PERFORMANCE METRICS', title: 'Core Performance Indicators', subtitle: 'Quarterly progress against targets', bullets: ['Primary KPI tracking ahead of baseline target', 'Efficiency gains across core operations', 'Key risk metric monitored for next quarter'] },
  { id: 'three_pillar', name: 'Three-Pillar Strategy', layout: 'three_column_cards', kicker: 'STRATEGIC PILLARS', title: 'Three Core Growth Pillars', subtitle: 'Balanced execution framework', bullets: ['Pillar 1: Foundation & Reliability', 'Pillar 2: Customer Experience & Adoption', 'Pillar 3: Scale & Long-Term Advantage'] },
  { id: 'roadmap', name: 'Timeline Roadmap', layout: 'timeline_horizontal', kicker: 'EXECUTION ROADMAP', title: 'Phased Implementation Plan', subtitle: 'Clear milestones across upcoming quarters', bullets: ['Phase 1: Discovery, alignment, and core setup', 'Phase 2: Pilot rollout and measurable validation', 'Phase 3: Full-scale deployment and optimization'] },
  { id: 'comparison', name: 'Comparison Matrix', layout: 'comparison_two_col', kicker: 'DECISION MATRIX', title: 'Comparing Strategic Options', subtitle: 'Trade-offs, benefits, and recommended path', bullets: ['Option A: Faster launch with lower upfront cost', 'Option B: Higher scalability and long-term control', 'Recommendation: Phased hybrid adoption'] },
  { id: 'quote_spotlight', name: 'Executive Quote', layout: 'full_image_quote', kicker: 'PERSPECTIVE', title: 'Defining Principle', quote: 'Clarity of strategy and consistency of execution create lasting advantage.', subtitle: 'Leadership Perspective' },
  { id: 'closing_qa', name: 'Summary & Q&A', layout: 'closing_cta', kicker: 'NEXT STEPS', title: 'Summary & Discussion', subtitle: 'Key decisions required and open questions', bullets: ['Confirm alignment on recommended approach', 'Assign owners and milestone dates', 'Open floor for stakeholder discussion'] }
]);

export function estimateSlideSpeakingSeconds(slide) {
  if (!slide || typeof slide !== 'object') return 25;
  const parts = [
    slide.title || '',
    slide.subtitle || '',
    slide.quote || '',
    slide.callout || '',
    ...(Array.isArray(slide.bullets) ? slide.bullets : []),
    slide.speakerNotes || ''
  ];
  const words = parts.join(' ').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(15, Math.round((words / 135) * 60));
}

export function analyzeSlideWordDensity(slide) {
  const visible = [
    slide?.title || '',
    slide?.subtitle || '',
    slide?.quote || '',
    slide?.callout || '',
    ...(Array.isArray(slide?.bullets) ? slide.bullets : [])
  ].join(' ').trim();
  const words = visible ? visible.split(/\s+/).filter(Boolean).length : 0;
  const status = words > 75 ? 'dense' : (words > 50 ? 'moderate' : 'crisp');
  return { words, status, recommendedMax: 65 };
}

export function findAndReplaceInDeck(payload, findText, replaceText, caseSensitive = false) {
  const needle = String(findText || '');
  if (!needle || !payload || !Array.isArray(payload.slides)) return { replaced: 0 };
  const flags = caseSensitive ? 'g' : 'gi';
  const rx = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
  let replaced = 0;
  const swap = (val) => {
    if (typeof val !== 'string' || !val) return val;
    const matches = val.match(rx);
    if (matches) replaced += matches.length;
    return val.replace(rx, String(replaceText ?? ''));
  };
  if (payload.metadata?.title) payload.metadata.title = swap(payload.metadata.title);
  for (const s of payload.slides) {
    s.title = swap(s.title);
    s.subtitle = swap(s.subtitle);
    s.kicker = swap(s.kicker);
    s.quote = swap(s.quote);
    s.callout = swap(s.callout);
    s.speakerNotes = swap(s.speakerNotes);
    if (Array.isArray(s.bullets)) s.bullets = s.bullets.map(swap);
  }
  return { replaced };
}

export function buildAutoAgendaSlide(payload) {
  const titles = (payload?.slides || []).slice(1, 7).map((sl, i) => `${i + 1}. ${sl.title || 'Section ' + (i + 1)}`);
  return {
    slideNumber: 2,
    layout: 'split_image_text',
    kicker: 'AGENDA',
    title: 'Presentation Overview',
    subtitle: 'Key topics covered in this briefing',
    bullets: titles.length ? titles : ['Introduction & Context', 'Core Findings', 'Strategic Recommendations', 'Next Steps'],
    speakerNotes: 'Walk the audience briefly through the structure of the presentation and key objectives.'
  };
}

export function buildAutoSummarySlide(payload) {
  const highlights = (payload?.slides || [])
    .slice(1)
    .map(sl => sl.title)
    .filter(Boolean)
    .slice(0, 5);
  return {
    slideNumber: (payload?.slides?.length || 1) + 1,
    layout: 'closing_cta',
    kicker: 'KEY TAKEAWAYS',
    title: 'Executive Summary & Next Steps',
    subtitle: 'Core conclusions from this presentation',
    bullets: highlights.length ? highlights : ['Confirm strategic alignment', 'Initiate next implementation phase', 'Review progress at next milestone'],
    speakerNotes: 'Reinforce the core message and invite final questions or decisions.'
  };
}

export function formatDeckAsMarkdown(payload) {
  const title = payload?.metadata?.title || 'Presentation';
  const lines = [`# ${title}`, ''];
  (payload?.slides || []).forEach((s, i) => {
    const sec = estimateSlideSpeakingSeconds(s);
    lines.push(`## Slide ${i + 1}: ${s.title || 'Untitled'} (${sec}s)`);
    if (s.subtitle) lines.push(`*${s.subtitle}*`);
    if (Array.isArray(s.bullets) && s.bullets.length) {
      lines.push('');
      s.bullets.forEach(b => lines.push(`- ${b}`));
    }
    if (s.quote) lines.push(`\n> "${s.quote}"`);
    if (s.speakerNotes) lines.push(`\n**Speaker Notes:** ${s.speakerNotes}`);
    lines.push('');
  });
  return lines.join('\n');
}

export function exportExecutiveHandoutHtml(payload) {
  const title = esc(payload?.metadata?.title || 'Presentation Handout');
  const totalMin = estimateTalkMinutes(payload);
  const body = (payload?.slides || []).map((s, i) => {
    const sec = estimateSlideSpeakingSeconds(s);
    const bullets = Array.isArray(s.bullets) && s.bullets.length
      ? `<ul>${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>`
      : '';
    const notes = s.speakerNotes ? `<div class="notes"><strong>Speaker Notes:</strong> ${esc(s.speakerNotes)}</div>` : '';
    return `<section class="card"><div class="meta">Slide ${i + 1} · ~${sec}s</div><h2>${esc(s.title || 'Untitled')}</h2>${s.subtitle ? `<p class="sub">${esc(s.subtitle)}</p>` : ''}${bullets}${notes}</section>`;
  }).join('');
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title} — Executive Handout</title><style>body{font-family:Inter,system-ui,sans-serif;max-width:860px;margin:32px auto;padding:0 24px;color:#0f172a;line-height:1.6}header{border-bottom:2px solid #e2e8f0;padding-bottom:14px;margin-bottom:24px}h1{margin:0 0 4px;font-size:26px}.meta-top{color:#64748b;font-size:13px}.card{border:1px solid #e2e8f0;border-radius:12px;padding:18px 22px;margin-bottom:16px;page-break-inside:avoid}.meta{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#4f46e5;margin-bottom:6px}h2{margin:0 0 6px;font-size:18px}.sub{color:#475569;margin:0 0 10px;font-size:14px}ul{margin:8px 0 0;padding-left:20px}li{margin-bottom:5px;font-size:14px}.notes{margin-top:12px;padding:10px 12px;background:#f8fafc;border-left:3px solid #6366f1;font-size:13px;color:#334155}@media print{body{margin:0;max-width:none}}</style></head><body><header><h1>${title}</h1><div class="meta-top">${(payload?.slides || []).length} slides · Estimated speaking time: ~${totalMin} min · Prepared with ArixAI Presentation Studio</div></header>${body}</body></html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(payload?.metadata?.title || 'presentation').replace(/[^a-z0-9]+/gi, '_').slice(0, 48)}_handout.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function loadSavedBrandKits() {
  try { return JSON.parse(localStorage.getItem(BRAND_KITS_STORAGE_KEY) || '[]') || []; } catch { return []; }
}

export function saveBrandKit(kit) {
  const list = loadSavedBrandKits().filter(k => k.name !== kit.name);
  list.unshift({ ...kit, savedAt: new Date().toISOString() });
  try { localStorage.setItem(BRAND_KITS_STORAGE_KEY, JSON.stringify(list.slice(0, 12))); } catch {}
  return list;
}

export function handoffPresentationTo(targetEngine, payload) {
  const digest = formatDeckAsMarkdown(payload);
  const title = payload?.metadata?.title || 'Presentation';
  if (typeof window !== 'undefined' && window.ArixInterconnect && typeof window.ArixInterconnect.handoff === 'function') {
    window.ArixInterconnect.handoff(targetEngine, digest, { source: 'slides', title, payload });
    return true;
  }
  if (typeof window !== 'undefined' && window.ArixStudioPowerpack) {
    if (targetEngine === 'vault' && typeof window.ArixStudioPowerpack.pinToVault === 'function') {
      window.ArixStudioPowerpack.pinToVault(digest, `Slides: ${title}`);
      return true;
    }
    if (typeof window.ArixStudioPowerpack.handoffToEngine === 'function') {
      window.ArixStudioPowerpack.handoffToEngine(targetEngine, digest);
      return true;
    }
  }
  return false;
}

export function mountPresentationStudio(container, artifactId, initialPayload) {
  if (!container) return;
  injectStudioStyles();

  let payload = JSON.parse(JSON.stringify(initialPayload || { metadata: { title: 'Presentation' }, slides: [] }));
  if (!Array.isArray(payload.slides) || !payload.slides.length) {
    payload.slides = [{ slideNumber: 1, layout: 'title_slide', title: payload.metadata?.title || 'Untitled Presentation', subtitle: 'Click to edit' }];
  }

  let activeIdx = 0;
  const undoStack = [];
  const redoStack = [];
  const MAX_HISTORY = 25;

  function snapshotForUndo() {
    undoStack.push(JSON.stringify(payload));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
  }

  function persist() {
    payload.metadata = payload.metadata || {};
    payload.metadata.slideCount = payload.slides.length;
    payload.slides.forEach((s, i) => { s.slideNumber = i + 1; });
    if (window.ARTIFACT_STORE && artifactId) {
      window.ARTIFACT_STORE[artifactId] = JSON.stringify(payload);
    }
  }

  function openCustomDesignDrawer() {
    const pal = getPalette(payload);
    let selFont = pal.fontPairing || STUDIO_FONT_PAIRINGS[1].id;
    let selTex = pal.texture || 'silk-aurora';
    let selCard = pal.cardStyle || 'elevated';

    const overlay = document.createElement('div');
    overlay.className = 'axppt-drawer';
    overlay.innerHTML = `
      <div class="axppt-drawer-card" style="max-width:740px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div>
            <div style="font-size:16px;font-weight:800;letter-spacing:-0.02em;">Style & Theme</div>
            <div style="font-size:11.5px;color:#94a3b8;">Adjust colors, fonts, or generate a new custom look with AI.</div>
          </div>
          <button type="button" class="axppt-btn" id="axppt-dna-close">Close</button>
        </div>

        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.1em;color:#38bdf8;margin-bottom:6px;">1. Bespoke Palette</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:16px;">
          <label style="font-size:11px;color:#cbd5e1;display:flex;justify-content:space-between;align-items:center;background:#162033;padding:7px 9px;border-radius:9px;">Canvas <input type="color" id="dna-bg" value="${esc(pal.bg)}"/></label>
          <label style="font-size:11px;color:#cbd5e1;display:flex;justify-content:space-between;align-items:center;background:#162033;padding:7px 9px;border-radius:9px;">Surface <input type="color" id="dna-surf" value="${esc(pal.surface)}"/></label>
          <label style="font-size:11px;color:#cbd5e1;display:flex;justify-content:space-between;align-items:center;background:#162033;padding:7px 9px;border-radius:9px;">Accent 1 <input type="color" id="dna-a" value="${esc(pal.a)}"/></label>
          <label style="font-size:11px;color:#cbd5e1;display:flex;justify-content:space-between;align-items:center;background:#162033;padding:7px 9px;border-radius:9px;">Accent 2 <input type="color" id="dna-b" value="${esc(pal.b)}"/></label>
        </div>

        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.1em;color:#38bdf8;margin-bottom:6px;">2. Premium Typography Pairing (Web + Native PPTX)</div>
        <div class="axppt-chip-grid" id="dna-fonts-grid" style="margin-bottom:16px;">
          ${STUDIO_FONT_PAIRINGS.map(fp => `
            <button type="button" class="axppt-choice-card ${fp.id === selFont ? 'selected' : ''}" data-font-id="${fp.id}">
              <div style="font-family:${fp.webHeading};font-size:14px;font-weight:${fp.headingWeight};line-height:1.15;margin-bottom:3px;">${esc(fp.name)}</div>
              <div style="font-size:10px;color:#94a3b8;">${esc(fp.tagline)}</div>
            </button>`).join('')}
        </div>

        <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.1em;color:#38bdf8;margin-bottom:6px;">3. Premium Surface Texture</div>
        <div class="axppt-chip-grid" id="dna-tex-grid" style="margin-bottom:16px;">
          ${STUDIO_TEXTURES.map(tx => `
            <button type="button" class="axppt-choice-card ${tx.id === selTex ? 'selected' : ''}" data-tex-id="${tx.id}">
              <div style="font-size:12px;font-weight:700;margin-bottom:2px;">${esc(tx.name)}</div>
              <div style="font-size:10px;color:#94a3b8;line-height:1.3;">${esc(tx.desc)}</div>
            </button>`).join('')}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid rgba(148,163,184,0.16);">
          <div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="axppt-btn axppt-btn-accent" id="dna-ai-gen">✨ Generate New Look</button><button type="button" class="axppt-btn" id="dna-vlm-check">🔍 Inspect & Repair Slide</button></div>
          <div style="display:flex;gap:8px;align-items:center;">
            <select id="dna-card-style" class="axppt-btn" style="padding:6px 9px;">
              ${STUDIO_CARD_STYLES.map(cs => `<option value="${cs.id}" ${cs.id === selCard ? 'selected' : ''}>Cards: ${cs.name}</option>`).join('')}
            </select>
            <button type="button" class="axppt-btn axppt-btn-primary" id="dna-apply">Apply Style</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    overlay.querySelectorAll('[data-font-id]').forEach(btn => {
      btn.onclick = () => {
        selFont = btn.getAttribute('data-font-id');
        overlay.querySelectorAll('[data-font-id]').forEach(b => b.classList.toggle('selected', b === btn));
      };
    });
    overlay.querySelectorAll('[data-tex-id]').forEach(btn => {
      btn.onclick = () => {
        selTex = btn.getAttribute('data-tex-id');
        overlay.querySelectorAll('[data-tex-id]').forEach(b => b.classList.toggle('selected', b === btn));
      };
    });

    overlay.querySelector('#axppt-dna-close').onclick = () => overlay.remove();
    const vlmBtn = overlay.querySelector('#dna-vlm-check');
    if (vlmBtn) {
      vlmBtn.onclick = async () => {
        vlmBtn.disabled = true;
        vlmBtn.textContent = 'Inspecting slide...';
        try {
          const stageEl = container.querySelector('#axppt-stage');
          const geomDefects = detectDomOverflowDefects(stageEl);
          const res = await fetch('/api/presentation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'vlm_inspect_repair',
              slide: payload.slides[activeIdx],
              topic: payload.metadata?.topic || payload.metadata?.title || '',
              geometryDefects: geomDefects
            })
          });
          const data = await res.json();
          if (data?.ok && data.slide) {
            if (data.repaired) {
              snapshotForUndo();
              payload.slides[activeIdx] = data.slide;
              persist();
              overlay.remove();
              render();
              notify('Slide repaired cleanly!');
            } else {
              overlay.remove();
              notify('Slide passed all quality checks!');
            }
          } else {
            notify('Could not inspect slide right now.');
            vlmBtn.disabled = false;
            vlmBtn.textContent = '🔍 Inspect & Repair Slide';
          }
        } catch {
          notify('Inspection request failed');
          vlmBtn.disabled = false;
          vlmBtn.textContent = '🔍 Inspect & Repair Slide';
        }
      };
    }
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    overlay.querySelector('#dna-apply').onclick = () => {
      snapshotForUndo();
      const bg = overlay.querySelector('#dna-bg').value;
      const isLight = relLuminance(bg) > 0.42;
      const fp = STUDIO_FONT_PAIRINGS.find(p => p.id === selFont) || STUDIO_FONT_PAIRINGS[1];
      payload.metadata.themeId = 'custom-atelier';
      payload.metadata.themeName = `Atelier ${fp.name}`;
      payload.metadata.palette = {
        ...pal,
        id: 'custom-atelier',
        name: `Atelier ${fp.name}`,
        isCustomBespoke: true,
        mode: isLight ? 'light' : 'dark',
        bg,
        surface: overlay.querySelector('#dna-surf').value,
        ink: isLight ? '#0F172A' : '#F8FAFC',
        muted: isLight ? '#334155' : '#CBD5E1',
        a: overlay.querySelector('#dna-a').value,
        b: overlay.querySelector('#dna-b').value,
        fontPairing: fp.id,
        fontPairingName: fp.name,
        headingFont: fp.pptxHeading,
        bodyFont: fp.pptxBody,
        webHeading: fp.webHeading,
        webBody: fp.webBody,
        webMono: fp.webMono,
        headingWeight: fp.headingWeight,
        headingTracking: fp.headingTracking,
        texture: selTex,
        cardStyle: overlay.querySelector('#dna-card-style').value
      };
      persist();
      overlay.remove();
      render();
      notify(`Applied ${fp.name} + ${selTex} texture!`);
    };
    overlay.querySelector('#dna-ai-gen').onclick = async () => {
      const btn = overlay.querySelector('#dna-ai-gen');
      btn.disabled = true;
      btn.textContent = 'Synthesizing bespoke atelier DNA...';
      try {
        const res = await fetch('/api/presentation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'regenerate_design', topic: payload.metadata?.topic || payload.metadata?.title || 'Presentation', currentBg: pal.bg })
        });
        const data = await res.json();
        if (data?.ok && data.palette) {
          snapshotForUndo();
          payload.metadata.themeId = data.palette.id;
          payload.metadata.themeName = data.palette.name;
          payload.metadata.palette = data.palette;
          persist();
          overlay.remove();
          render();
          notify(`Applied bespoke look: ${data.palette.name}`);
        } else {
          notify('Could not generate new look right now.');
          btn.disabled = false;
          btn.textContent = '✨ Generate New Look';
        }
      } catch {
        notify('Design request failed');
        btn.disabled = false;
        btn.textContent = '✨ Generate New Look';
      }
    };
  }

  function openQualityAuditDrawer() {
    const audit = computeDeckQualityAudit(payload);
    const overlay = document.createElement('div');
    overlay.className = 'axppt-drawer';
    overlay.innerHTML = `
      <div class="axppt-drawer-card" style="max-width:600px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div>
            <div style="font-size:16px;font-weight:800;">✦ Executive Deck Quality & Pacing Audit</div>
            <div style="font-size:11.5px;color:#94a3b8;">Overall Score: <strong style="color:#34d399;">${audit.score}/100</strong> • Estimated Talk Time: <strong>~${audit.talkMinutes} min</strong></div>
          </div>
          <button type="button" class="axppt-btn" id="axppt-audit-close">Close</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:9px;margin-bottom:16px;">
          ${audit.metrics.map(m => `
            <div style="background:#111a2e;border:1px solid rgba(148,163,184,0.18);border-radius:10px;padding:9px 12px;">
              <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:5px;">
                <span>${esc(m.label)} <span style="font-weight:500;color:#94a3b8;">(${esc(m.detail)})</span></span>
                <span style="color:${m.score >= 85 ? '#34d399' : '#fbbf24'};">${m.score}%</span>
              </div>
              <div style="height:5px;background:rgba(148,163,184,0.16);border-radius:999px;overflow:hidden;">
                <div style="width:${m.score}%;height:100%;background:${m.score >= 85 ? 'linear-gradient(90deg,#34d399,#38bdf8)' : 'linear-gradient(90deg,#f59e0b,#fbbf24)'};"></div>
              </div>
            </div>`).join('')}
        </div>
        ${audit.issues.length ? `
          <div style="background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.28);border-radius:10px;padding:10px 12px;margin-bottom:14px;">
            <div style="font-size:11px;font-weight:800;color:#fbbf24;text-transform:uppercase;margin-bottom:5px;">Actionable Recommendations</div>
            <ul style="margin:0;padding-left:16px;font-size:12px;color:#e2e8f0;line-height:1.5;">
              ${audit.issues.slice(0, 6).map(x => `<li>${esc(x)}</li>`).join('')}
            </ul>
          </div>` : `<div style="background:rgba(16,185,129,0.1);border:1px solid rgba(52,211,153,0.3);border-radius:10px;padding:10px 12px;margin-bottom:14px;font-size:12px;color:#34d399;">All 5 executive quality dimensions are publication-ready.</div>`}
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="axppt-btn axppt-btn-primary" id="axppt-audit-autofix">✨ Auto-Fix & Polish Deck</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector('#axppt-audit-close').onclick = () => overlay.remove();
    overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
    overlay.querySelector('#axppt-audit-autofix').onclick = () => {
      snapshotForUndo();
      const count = autoPolishDeck(payload);
      persist();
      overlay.remove();
      render();
      notify(count ? `Auto-polished ${count} deck improvement(s)!` : 'Deck is already in top shape!');
    };
  }

    function openImageSwapperDrawer(slideIdx, slotIdx = -1) {
    const s = payload.slides[slideIdx];
    const overlay = document.createElement('div');
    overlay.className = 'axppt-drawer';
    overlay.innerHTML = `
      <div class="axppt-drawer-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <div style="font-size:15px;font-weight:800;">Find Photo — Slide ${slideIdx + 1}${slotIdx >= 0 ? ` (Photo ${slotIdx + 1})` : ''}</div>
            <div style="font-size:11.5px;color:#94a3b8;">Search high-resolution photography for this slide.</div>
          </div>
          <button type="button" class="axppt-btn" id="axppt-close-img">Close</button>
        </div>
        <div style="display:flex;gap:8px;">
          <input id="axppt-img-q" type="text" value="${esc(s.imageQuery || s.title || '')}" placeholder="Search real photography..." style="flex:1;padding:9px 12px;border-radius:10px;background:#162033;color:#fff;border:1px solid rgba(148,163,184,0.3);font-size:13px;"/>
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
        status.textContent = 'No live images found. Try concrete real-world nouns (e.g. architecture, laboratory, landmark).';
        return;
      }
      status.textContent = `Select a photo to use on this slide:`;
      list.forEach(img => {
        const card = document.createElement('div');
        card.className = 'axppt-img-item';
        card.innerHTML = `<img src="${esc(img.thumbUrl || img.url)}" alt="${esc(img.title || '')}" loading="lazy"/>
          <div style="padding:7px 9px;font-size:10.5px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(img.source || 'Live')} • ${esc(img.title || 'Photo')}</div>`;
        card.onclick = () => {
          snapshotForUndo();
          if (slotIdx >= 0) {
            if (!Array.isArray(s.secondaryImages)) s.secondaryImages = [];
            s.secondaryImages[slotIdx] = { url: img.url, thumbUrl: img.thumbUrl || img.url, attribution: img.attribution || img.source, source: img.source, title: img.title };
            if (slotIdx === 0) { s.imageUrl = img.url; s.imageAttribution = img.attribution || img.source; }
          } else {
            s.imageUrl = img.url;
            s.imageAttribution = img.attribution || img.source || 'Live Web Image';
            s.imageSource = img.source || 'Keyless Live Search';
          }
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
      status.textContent = 'Searching photos...';
      try {
        const res = await fetch('/api/image-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'search', query: q, orientation: 'landscape', count: 12 })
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
    let showNotes = true;
    const startMs = Date.now();
    const overlay = document.createElement('div');
    overlay.className = 'axppt-present';
    document.body.appendChild(overlay);
    let timerHandle = null;

    function draw() {
      const palette = getPalette(payload);
      const s = payload.slides[pIdx];
      const nextS = payload.slides[pIdx + 1];
      const pct = Math.round(((pIdx + 1) / payload.slides.length) * 100);
      const elapsedSec = Math.floor((Date.now() - startMs) / 1000);
      const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
      const ss = String(elapsedSec % 60).padStart(2, '0');
      overlay.innerHTML = `
        <div style="width:min(1200px,95vw);height:4px;background:rgba(148,163,184,0.2);border-radius:999px;overflow:hidden;margin-bottom:10px;">
          <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,${palette.a},${palette.b});transition:width .25s;"></div>
        </div>
        <div style="width:min(1200px,95vw);aspect-ratio:16/9;border-radius:14px;overflow:hidden;box-shadow:0 30px 90px rgba(0,0,0,0.75);">
          ${renderSlideStageHTML(s, palette, payload.slides.length, false)}
        </div>
        <div style="width:min(1200px,95vw);display:flex;justify-content:space-between;align-items:center;margin-top:12px;color:#cbd5e1;font-size:12.5px;gap:12px;">
          <div style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${showNotes ? `<strong>Notes:</strong> ${escMath(s.speakerNotes || '—')}` : (nextS ? `<strong>Up Next:</strong> ${escMath(nextS.title)}` : 'End of presentation')}</div>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
            <span id="axppt-p-clock" style="color:#94a3b8;font-variant-numeric:tabular-nums;">${mm}:${ss}</span>
            <button type="button" class="axppt-btn" id="axppt-p-grid">⊞ Grid (G)</button>
            <button type="button" class="axppt-btn" id="axppt-p-fs">⛶ Full</button>
            <button type="button" class="axppt-btn" id="axppt-p-notes">${showNotes ? 'Hide Notes' : 'Show Notes'}</button>
            <button type="button" class="axppt-btn" id="axppt-p-prev">← Prev</button>
            <span>${pIdx + 1} / ${payload.slides.length}</span>
            <button type="button" class="axppt-btn" id="axppt-p-next">Next →</button>
            <button type="button" class="axppt-btn" id="axppt-p-exit">Exit (Esc)</button>
          </div>
        </div>`;
      hydrateChartsInContainer(overlay);
      overlay.querySelector('#axppt-p-prev').onclick = () => { if (pIdx > 0) { pIdx--; draw(); } };
      overlay.querySelector('#axppt-p-next').onclick = () => { if (pIdx < payload.slides.length - 1) { pIdx++; draw(); } };
      overlay.querySelector('#axppt-p-notes').onclick = () => { showNotes = !showNotes; draw(); };
      overlay.querySelector('#axppt-p-fs').onclick = () => { if (!document.fullscreenElement) overlay.requestFullscreen?.().catch(() => {}); else document.exitFullscreen?.().catch(() => {}); };
      overlay.querySelector('#axppt-p-grid').onclick = () => {
        const g = document.createElement('div');
        g.className = 'axppt-drawer';
        g.innerHTML = `<div class="axppt-drawer-card" style="max-width:920px;"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><strong>Jump to Slide (${payload.slides.length} slides)</strong><button type="button" class="axppt-btn" id="pg-close">Close</button></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;">${payload.slides.map((sl, i) => `<button type="button" class="axppt-choice-card ${i===pIdx?'selected':''}" data-jump="${i}"><div style="font-size:10px;color:#38bdf8;font-weight:800;">SLIDE ${i+1} • ${esc(LAYOUT_LABELS[sl.layout]||sl.layout)}</div><div style="font-size:12px;font-weight:700;margin-top:3px;">${escMath(sl.title||'Slide')}</div></button>`).join('')}</div></div>`;
        document.body.appendChild(g);
        g.querySelector('#pg-close').onclick = () => g.remove();
        g.onclick = (ev) => { if (ev.target === g) g.remove(); };
        g.querySelectorAll('[data-jump]').forEach(btn => { btn.onclick = () => { pIdx = Number(btn.getAttribute('data-jump')) || 0; g.remove(); draw(); }; });
      };
      overlay.querySelector('#axppt-p-exit').onclick = cleanup;
    }

    timerHandle = setInterval(() => {
      const clk = overlay.querySelector('#axppt-p-clock');
      if (!clk) return;
      const elapsedSec = Math.floor((Date.now() - startMs) / 1000);
      clk.textContent = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;
    }, 1000);

    function onKey(e) {
      if (e.key === 'Escape') cleanup();
      else if (e.key === 'ArrowRight' || e.key === ' ') { if (pIdx < payload.slides.length - 1) { pIdx++; draw(); } }
      else if (e.key === 'ArrowLeft') { if (pIdx > 0) { pIdx--; draw(); } } else if (e.key === 'g' || e.key === 'G') { overlay.querySelector('#axppt-p-grid')?.click(); }
    }
    function cleanup() {
      clearInterval(timerHandle);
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
        snapshotForUndo();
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


  function openV16ToolsDrawer() {
    const existing = document.getElementById('axppt-v16-drawer');
    if (existing) existing.remove();
    const s = payload.slides[activeIdx] || {};
    const density = analyzeSlideWordDensity(s);
    const kits = loadSavedBrandKits();
    const modal = document.createElement('div');
    modal.id = 'axppt-v16-drawer';
    modal.style.cssText = 'position:fixed;inset:0;z-index:10060;background:rgba(2,6,23,0.72);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div style="width:100%;max-width:740px;max-height:88vh;overflow-y:auto;background:#0f172a;color:#f8fafc;border:1px solid rgba(148,163,184,0.22);border-radius:18px;padding:22px;box-shadow:0 24px 64px rgba(0,0,0,0.55);font-family:Inter,system-ui,sans-serif;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;padding-bottom:12px;border-bottom:1px solid rgba(148,163,184,0.16);">
          <div>
            <div style="font-size:16px;font-weight:700;">Presentation Studio Tools</div>
            <div style="font-size:12px;color:#94a3b8;">Polish slides, apply brand kits, export handouts, or continue in another ArixAI studio.</div>
          </div>
          <button type="button" id="axppt-v16-close" class="axppt-btn">Close</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">
          <div style="background:rgba(30,41,59,0.55);border:1px solid rgba(148,163,184,0.16);border-radius:14px;padding:14px;">
            <div style="font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:8px;">Executive Polish & Slide Templates</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
              <button type="button" class="axppt-btn" data-tone="Rewrite this slide in crisp executive boardroom tone with concise bullets">Executive</button>
              <button type="button" class="axppt-btn" data-tone="Trim this slide to under 50 punchy words for effortless scannability">Trim Concise (${density.words}w)</button>
              <button type="button" class="axppt-btn" data-tone="Refine this slide into compelling narrative storytelling">Storytelling</button>
              <button type="button" class="axppt-btn" data-tone="Refine this slide in formal academic clarity">Academic</button>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
              <button type="button" class="axppt-btn" id="axppt-v16-add-agenda">+ Agenda Slide</button>
              <button type="button" class="axppt-btn" id="axppt-v16-add-summary">+ Summary Slide</button>
              <button type="button" class="axppt-btn" id="axppt-v16-teleprompter">Teleprompter View</button>
            </div>
            <div style="display:flex;gap:6px;">
              <select id="axppt-v16-tpl-sel" class="axppt-btn" style="flex:1;">
                ${SLIDE_TEMPLATE_LIBRARY.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}
              </select>
              <button type="button" class="axppt-btn axppt-btn-accent" id="axppt-v16-insert-tpl">Insert</button>
            </div>
          </div>

          <div style="background:rgba(30,41,59,0.55);border:1px solid rgba(148,163,184,0.16);border-radius:14px;padding:14px;">
            <div style="font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:8px;">Deck-Wide Find & Replace</div>
            <input id="axppt-v16-find" type="text" placeholder="Find text across all slides..." style="width:100%;margin-bottom:6px;padding:7px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.25);background:#020617;color:#f8fafc;font-size:12px;"/>
            <input id="axppt-v16-repl" type="text" placeholder="Replace with..." style="width:100%;margin-bottom:8px;padding:7px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.25);background:#020617;color:#f8fafc;font-size:12px;"/>
            <button type="button" class="axppt-btn axppt-btn-primary" id="axppt-v16-run-replace" style="width:100%;justify-content:center;">Replace Across Deck</button>
          </div>

          <div style="background:rgba(30,41,59,0.55);border:1px solid rgba(148,163,184,0.16);border-radius:14px;padding:14px;">
            <div style="font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:8px;">Brand Kits & Portable Exports</div>
            <div style="display:flex;gap:6px;margin-bottom:8px;">
              <input id="axppt-v16-kit-name" type="text" placeholder="Save current style as Brand Kit..." style="flex:1;padding:6px 10px;border-radius:8px;border:1px solid rgba(148,163,184,0.25);background:#020617;color:#f8fafc;font-size:12px;"/>
              <button type="button" class="axppt-btn" id="axppt-v16-save-kit">Save</button>
            </div>
            ${kits.length ? `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;">${kits.map((k, idx) => `<button type="button" class="axppt-btn" data-apply-kit="${idx}">${esc(k.name)}</button>`).join('')}</div>` : ''}
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" class="axppt-btn" id="axppt-v16-handout">Executive Handout</button>
              <button type="button" class="axppt-btn" id="axppt-v16-export-md">Markdown (.md)</button>
              <button type="button" class="axppt-btn" id="axppt-v16-export-json">Backup (.json)</button>
              <button type="button" class="axppt-btn" id="axppt-v16-import-json">Import JSON</button>
            </div>
          </div>

          <div style="background:rgba(30,41,59,0.55);border:1px solid rgba(148,163,184,0.16);border-radius:14px;padding:14px;">
            <div style="font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:8px;">Continue This Deck In Another Studio</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <button type="button" class="axppt-btn" data-handoff="study">Study Studio</button>
              <button type="button" class="axppt-btn" data-handoff="podcast">Audio Podcast</button>
              <button type="button" class="axppt-btn" data-handoff="code">Interactive Web App</button>
              <button type="button" class="axppt-btn" data-handoff="workspace">Workspace Agent</button>
              <button type="button" class="axppt-btn" data-handoff="brainmap">Visual Brain Map</button>
              <button type="button" class="axppt-btn" data-handoff="vault">Save to Vault</button>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const closeModal = () => modal.remove();
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.querySelector('#axppt-v16-close').onclick = closeModal;
    modal.querySelectorAll('[data-tone]').forEach(btn => {
      btn.onclick = () => { const instr = btn.getAttribute('data-tone'); closeModal(); aiRefineSlide(instr); };
    });
    modal.querySelector('#axppt-v16-add-agenda').onclick = () => {
      snapshotForUndo();
      payload.slides.splice(Math.min(1, payload.slides.length), 0, buildAutoAgendaSlide(payload));
      activeIdx = Math.min(1, payload.slides.length - 1);
      persist(); render(); closeModal(); notify('Agenda slide added.');
    };
    modal.querySelector('#axppt-v16-add-summary').onclick = () => {
      snapshotForUndo();
      payload.slides.push(buildAutoSummarySlide(payload));
      activeIdx = payload.slides.length - 1;
      persist(); render(); closeModal(); notify('Summary slide added.');
    };
    modal.querySelector('#axppt-v16-insert-tpl').onclick = () => {
      const tplId = modal.querySelector('#axppt-v16-tpl-sel').value;
      const tpl = SLIDE_TEMPLATE_LIBRARY.find(t => t.id === tplId);
      if (!tpl) return;
      snapshotForUndo();
      payload.slides.splice(activeIdx + 1, 0, { ...JSON.parse(JSON.stringify(tpl)), slideNumber: activeIdx + 2, speakerNotes: '' });
      activeIdx++;
      persist(); render(); closeModal(); notify(`Inserted "${tpl.name}" slide.`);
    };
    modal.querySelector('#axppt-v16-run-replace').onclick = () => {
      const f = modal.querySelector('#axppt-v16-find').value;
      const r = modal.querySelector('#axppt-v16-repl').value;
      if (!f) { notify('Enter text to find.'); return; }
      snapshotForUndo();
      const res = findAndReplaceInDeck(payload, f, r, false);
      persist(); render(); closeModal();
      notify(res.replaced ? `Updated ${res.replaced} occurrence(s) across deck.` : 'No matching text found.');
    };
    modal.querySelector('#axppt-v16-save-kit').onclick = () => {
      const name = modal.querySelector('#axppt-v16-kit-name').value.trim();
      if (!name) { notify('Enter a brand kit name.'); return; }
      saveBrandKit({ name, palette: getPalette(payload), themeId: payload.metadata?.themeId || 'custom' });
      notify(`Saved Brand Kit "${name}".`);
      closeModal(); openV16ToolsDrawer();
    };
    modal.querySelectorAll('[data-apply-kit]').forEach(btn => {
      btn.onclick = () => {
        const kit = kits[Number(btn.getAttribute('data-apply-kit'))];
        if (!kit) return;
        snapshotForUndo();
        payload.metadata = { ...(payload.metadata || {}), themeId: kit.themeId || 'custom', themeName: kit.name, palette: kit.palette };
        persist(); render(); closeModal(); notify(`Applied Brand Kit "${kit.name}".`);
      };
    });
    modal.querySelector('#axppt-v16-handout').onclick = () => { exportExecutiveHandoutHtml(payload); notify('Executive handout downloaded.'); };
    modal.querySelector('#axppt-v16-export-md').onclick = () => {
      const blob = new Blob([formatDeckAsMarkdown(payload)], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `${(payload?.metadata?.title || 'presentation').replace(/[^a-z0-9]+/gi, '_').slice(0, 48)}.md`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      notify('Markdown outline downloaded.');
    };
    modal.querySelector('#axppt-v16-export-json').onclick = () => {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `${(payload?.metadata?.title || 'presentation').replace(/[^a-z0-9]+/gi, '_').slice(0, 48)}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      notify('Deck snapshot downloaded.');
    };
    modal.querySelector('#axppt-v16-import-json').onclick = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
      inp.onchange = async () => {
        try {
          const parsed = JSON.parse(await inp.files[0].text());
          if (!Array.isArray(parsed?.slides) || !parsed.slides.length) throw new Error('Invalid deck JSON');
          snapshotForUndo();
          payload.slides = parsed.slides;
          if (parsed.metadata) payload.metadata = { ...(payload.metadata || {}), ...parsed.metadata };
          activeIdx = 0; persist(); render(); closeModal(); notify(`Imported ${parsed.slides.length} slide(s).`);
        } catch { notify('Could not import file. Please choose a valid deck JSON.'); }
      };
      inp.click();
    };
    modal.querySelector('#axppt-v16-teleprompter').onclick = () => {
      closeModal();
      openPresenterMode();
      const notesOverlay = document.createElement('div');
      notesOverlay.id = 'axppt-v16-teleprompter-bar';
      notesOverlay.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:10090;max-width:760px;width:92%;background:rgba(15,23,42,0.92);color:#f8fafc;border:1px solid rgba(148,163,184,0.28);border-radius:14px;padding:12px 16px;font-size:13px;line-height:1.5;backdrop-filter:blur(8px);display:flex;align-items:flex-start;justify-content:space-between;gap:12px;';
      const startTs = Date.now();
      const refreshNotes = () => {
        const cur = payload.slides[activeIdx] || {};
        const elapsed = Math.floor((Date.now() - startTs) / 1000);
        const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
        const ss = String(elapsed % 60).padStart(2, '0');
        notesOverlay.innerHTML = `<div><div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#818cf8;margin-bottom:3px;">Presenter Teleprompter · Elapsed ${mm}:${ss} · Target ~${estimateSlideSpeakingSeconds(cur)}s</div><div>${esc(cur.speakerNotes || 'No speaker notes for this slide.')}</div></div><button type="button" id="axppt-tp-close" style="background:rgba(255,255,255,0.1);color:#fff;border:0;border-radius:8px;padding:4px 10px;cursor:pointer;font-size:11px;">Hide</button>`;
        const cBtn = notesOverlay.querySelector('#axppt-tp-close');
        if (cBtn) cBtn.onclick = () => { clearInterval(timer); notesOverlay.remove(); };
      };
      document.body.appendChild(notesOverlay);
      refreshNotes();
      const timer = setInterval(() => {
        if (!document.body.contains(notesOverlay)) { clearInterval(timer); return; }
        refreshNotes();
      }, 1000);
    };
    modal.querySelectorAll('[data-handoff]').forEach(btn => {
      btn.onclick = () => {
        const target = btn.getAttribute('data-handoff');
        closeModal();
        const ok = handoffPresentationTo(target, payload);
        if (ok) notify(`Sent presentation to ${target === 'vault' ? 'Knowledge Vault' : target}.`);
      };
    });
  }

  function render() {
    const palette = getPalette(payload);
    const audit = computeDeckQualityAudit(payload);
    if (activeIdx >= payload.slides.length) activeIdx = payload.slides.length - 1;
    if (activeIdx < 0) activeIdx = 0;
    const s = payload.slides[activeIdx];

    const isPhotoLayout = ['title_slide','section_divider','split_image_text','split_text_image','full_image_quote','closing_cta','photo_collage_trio','stat_hero_split','case_study_spotlight'].includes(s.layout);
    container.innerHTML = `
      <div class="axppt-root">
        <div class="axppt-topbar">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <div id="axppt-deck-title" contenteditable="true" style="font-size:15px;font-weight:700;letter-spacing:-0.015em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:320px;">${escMath(payload.metadata?.title || 'Presentation')}</div>
            <span style="font-size:11.5px;color:#94a3b8;white-space:nowrap;">${payload.slides.length} slides · ~${estimateTalkMinutes(payload)} min</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:7px;">
            <button type="button" class="axppt-btn" id="axppt-undo-btn" ${undoStack.length ? '' : 'disabled'} title="Undo">↶</button>
            <button type="button" class="axppt-btn" id="axppt-redo-btn" ${redoStack.length ? '' : 'disabled'} title="Redo">↷</button>
            <button type="button" class="axppt-btn" id="axppt-dna-btn">Style</button>
            <button type="button" class="axppt-btn" id="axppt-v16-tools-btn">Studio Tools</button>
            <button type="button" class="axppt-btn" id="axppt-present-btn">▶ Present</button>
            <button type="button" class="axppt-btn" id="axppt-pdf-btn">PDF</button>
            <button type="button" class="axppt-btn axppt-btn-primary" id="axppt-pptx-btn">⬇ Download PPTX</button>
          </div>
        </div>

        <div class="axppt-body">
          <aside class="axppt-rail" id="axppt-rail">
            ${payload.slides.map((sl, idx) => `
              <div class="axppt-thumb ${idx === activeIdx ? 'active' : ''}" data-slide-idx="${idx}" draggable="true">
                <div class="axppt-thumb-mini" style="background:${palette.bg};color:${palette.ink};border-top:2px solid ${palette.a};">
                  ${sl.imageUrl ? `<img src="${esc(sl.imageUrl)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.18;pointer-events:none;" onerror="this.style.display='none'"/>` : ''}
                  <div style="position:relative;z-index:1;font-weight:700;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">${escMath(sl.title || 'Slide ' + (idx + 1))}</div>
                  <div style="position:relative;z-index:1;display:flex;justify-content:flex-end;color:${palette.muted};font-size:8.5px;font-weight:600;">
                    <span>${idx + 1}</span>
                  </div>
                </div>
              </div>`).join('')}
            <button type="button" class="axppt-btn" id="axppt-add-slide" style="justify-content:center;">+ Add Slide</button>
          </aside>

          <main class="axppt-main">
            <div class="axppt-progress" id="axppt-export-progress"></div>

            <div class="axppt-stage-wrap">
              <div class="axppt-stage" id="axppt-stage">${renderSlideStageHTML(s, palette, payload.slides.length, true)}</div>
            </div>

            <div class="axppt-ai-bar">
              <input id="axppt-ai-custom-input" type="text" placeholder="Ask ArixAI to edit or redesign this slide..."/>
              <button type="button" class="axppt-btn axppt-btn-accent" id="axppt-ai-custom-go">Apply</button>
            </div>

            <div class="axppt-toolbar">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                <span style="font-size:12px;font-weight:600;color:#94a3b8;">Slide ${activeIdx + 1} of ${payload.slides.length} · ~${estimateSlideSpeakingSeconds(s)}s · ${analyzeSlideWordDensity(s).words}w</span>
                <select id="axppt-layout-sel" class="axppt-btn" style="padding:5px 8px;">
                  ${Object.entries(LAYOUT_LABELS).map(([k, lbl]) => `<option value="${k}" ${s.layout === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
                </select>
                ${isPhotoLayout ? `<button type="button" class="axppt-btn" id="axppt-swap-img">Change Photo</button>` : ''}
                ${s.layout === 'photo_collage_trio' ? `<button type="button" class="axppt-btn" id="axppt-swap-img2">Photo 2</button><button type="button" class="axppt-btn" id="axppt-swap-img3">Photo 3</button>` : ''}
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="axppt-btn" id="axppt-move-up" title="Move Up">↑</button>
                <button type="button" class="axppt-btn" id="axppt-move-dn" title="Move Down">↓</button>
                <button type="button" class="axppt-btn" id="axppt-dup-slide" title="Duplicate">⧉</button>
                <button type="button" class="axppt-btn" id="axppt-del-slide" title="Delete" style="color:#f87171;">✕</button>
              </div>
            </div>

            <div class="axppt-notes">
              <div style="font-size:11px;font-weight:600;color:#94a3b8;margin-bottom:6px;">Speaker Notes</div>
              <textarea id="axppt-notes-input" placeholder="Add presenter notes for this slide...">${esc(s.speakerNotes || '')}</textarea>
            </div>
          </main>
        </div>
      </div>`;

    hydrateChartsInContainer(container);
    applyAdaptivePhotoScrims(container);

    const titleEl = container.querySelector('#axppt-deck-title');
    titleEl.onblur = () => { payload.metadata.title = titleEl.innerText.trim() || 'Presentation'; persist(); };
    let dragFromIdx = -1;
    container.querySelectorAll('.axppt-thumb').forEach(el => {
      const idx = Number(el.getAttribute('data-slide-idx')) || 0;
      el.onclick = () => { activeIdx = idx; render(); };
      el.ondragstart = (e) => { dragFromIdx = idx; e.dataTransfer.effectAllowed = 'move'; };
      el.ondragover = (e) => { e.preventDefault(); el.classList.add('drag-over'); };
      el.ondragleave = () => el.classList.remove('drag-over');
      el.ondrop = (e) => {
        e.preventDefault();
        el.classList.remove('drag-over');
        if (dragFromIdx >= 0 && dragFromIdx !== idx) {
          snapshotForUndo();
          const [moved] = payload.slides.splice(dragFromIdx, 1);
          payload.slides.splice(idx, 0, moved);
          activeIdx = idx;
          persist();
          render();
          notify(`Moved slide to position #${idx + 1}`);
        }
        dragFromIdx = -1;
      };
    });
    const auditBtn = container.querySelector('#axppt-audit-btn');
    if (auditBtn) auditBtn.onclick = openQualityAuditDrawer;

    const stage = container.querySelector('#axppt-stage');
    stage.querySelectorAll('[contenteditable="true"]').forEach(el => {
      el.onfocus = () => { el.dataset.origVal = el.innerText; };
      el.onblur = () => {
        const val = el.innerText.trim();
        if (val === (el.dataset.origVal || '').trim()) return;
        snapshotForUndo();
        const field = el.getAttribute('data-field');
        if (field === 'title') s.title = val;
        else if (field === 'subtitle') s.subtitle = val;
        else if (field === 'quote') s.quote = val;
        else if (field === 'callout') s.callout = val;
        else if (field === 'bullet') {
          const bIdx = Number(el.getAttribute('data-idx'));
          if (!Array.isArray(s.bullets)) s.bullets = [];
          if (Number.isInteger(bIdx) && bIdx >= 0) s.bullets[bIdx] = val;
        } else if (field === 'photoCaption') {
          const pIdx = Number(el.getAttribute('data-idx'));
          if (!Array.isArray(s.photoCaptions)) s.photoCaptions = [];
          if (Number.isInteger(pIdx) && pIdx >= 0) s.photoCaptions[pIdx] = val;
        }
        persist();
      };
    });

    container.querySelector('#axppt-notes-input').oninput = (e) => { s.speakerNotes = e.target.value; persist(); };
    container.querySelector('#axppt-dna-btn').onclick = openCustomDesignDrawer;
    const v16ToolsBtn = container.querySelector('#axppt-v16-tools-btn');
    if (v16ToolsBtn) v16ToolsBtn.onclick = openV16ToolsDrawer;
    container.querySelector('#axppt-undo-btn').onclick = () => {
      if (!undoStack.length) return;
      redoStack.push(JSON.stringify(payload));
      payload = JSON.parse(undoStack.pop());
      persist();
      render();
    };
    container.querySelector('#axppt-redo-btn').onclick = () => {
      if (!redoStack.length) return;
      undoStack.push(JSON.stringify(payload));
      payload = JSON.parse(redoStack.pop());
      persist();
      render();
    };
    const themeSel = container.querySelector('#axppt-theme-sel');
    if (themeSel) {
      themeSel.onchange = (e) => {
        const next = STUDIO_THEMES.find(t => t.id === e.target.value);
        if (next) {
          snapshotForUndo();
          payload.metadata.themeId = next.id;
          payload.metadata.themeName = next.name;
          payload.metadata.palette = { ...next, isCustomBespoke: false };
          persist();
          render();
        }
      };
    }
    container.querySelector('#axppt-layout-sel').onchange = (e) => { snapshotForUndo(); smartMorphSlideData(s, e.target.value); persist(); render(); };
    const swap1 = container.querySelector('#axppt-swap-img');
    if (swap1) swap1.onclick = () => openImageSwapperDrawer(activeIdx, s.layout === 'photo_collage_trio' ? 0 : -1);
    const swap2 = container.querySelector('#axppt-swap-img2');
    if (swap2) swap2.onclick = () => openImageSwapperDrawer(activeIdx, 1);
    const swap3 = container.querySelector('#axppt-swap-img3');
    if (swap3) swap3.onclick = () => openImageSwapperDrawer(activeIdx, 2);

    const aiInput = container.querySelector('#axppt-ai-custom-input');
    const runCustomAi = () => {
      const q = aiInput.value.trim();
      if (!q) return;
      aiInput.value = '';
      aiRefineSlide(q);
    };
    container.querySelector('#axppt-ai-custom-go').onclick = runCustomAi;
    aiInput.onkeydown = (e) => { if (e.key === 'Enter') runCustomAi(); };

    container.querySelector('#axppt-present-btn').onclick = openPresenterMode;
    container.querySelector('#axppt-pdf-btn').onclick = () => exportPrintPdf16x9(payload);
    const htmlBtn = container.querySelector('#axppt-html-btn'); if (htmlBtn) htmlBtn.onclick = () => exportStandaloneHtml(payload);
    container.querySelector('#axppt-pptx-btn').onclick = async () => {
      const prog = container.querySelector('#axppt-export-progress');
      prog.style.display = 'block';
      await exportFailsafePPTX(artifactId, (m) => { prog.textContent = m; });
    };

    container.querySelector('#axppt-add-slide').onclick = () => {
      snapshotForUndo();
      payload.slides.splice(activeIdx + 1, 0, {
        slideNumber: activeIdx + 2,
        layout: 'split_image_text',
        kicker: 'NEW SLIDE',
        title: 'New Slide Title',
        subtitle: 'Click to edit subtitle',
        bullets: ['First key point', 'Second key point', 'Third key point'],
        speakerNotes: '',
        imageQuery: payload.metadata?.topic || 'modern architecture photography'
      });
      activeIdx++;
      persist();
      render();
    };
    container.querySelector('#axppt-dup-slide').onclick = () => {
      snapshotForUndo();
      payload.slides.splice(activeIdx + 1, 0, JSON.parse(JSON.stringify(s)));
      activeIdx++;
      persist();
      render();
    };
    container.querySelector('#axppt-move-up').onclick = () => {
      if (activeIdx <= 0) return;
      snapshotForUndo();
      [payload.slides[activeIdx - 1], payload.slides[activeIdx]] = [payload.slides[activeIdx], payload.slides[activeIdx - 1]];
      activeIdx--;
      persist();
      render();
    };
    container.querySelector('#axppt-move-dn').onclick = () => {
      if (activeIdx >= payload.slides.length - 1) return;
      snapshotForUndo();
      [payload.slides[activeIdx + 1], payload.slides[activeIdx]] = [payload.slides[activeIdx], payload.slides[activeIdx + 1]];
      activeIdx++;
      persist();
      render();
    };
    container.querySelector('#axppt-del-slide').onclick = () => {
      if (payload.slides.length <= 1) { notify('Cannot delete the only slide.'); return; }
      snapshotForUndo();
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
  STUDIO_FONT_PAIRINGS,
  STUDIO_TEXTURES,
  STUDIO_CARD_STYLES,
  LAYOUT_LABELS,
  formatMathForDisplay,
  ensureReadableColor,
  smartMorphSlideData,
  computeDeckQualityAudit,
  autoPolishDeck,
  sanitizeDeckForExport,
  estimateTalkMinutes,
  measureTextMetrics,
  extractDomGeometryToInches,
  detectDomOverflowDefects,
  applyAdaptivePhotoScrims,
  buildPptxSlidesWithPptxGen,
  mountPresentationStudio,
  exportFailsafePPTX,
  exportStandaloneHtml,
  exportPrintPdf16x9,
  PPT_V16_FEATURES_CATALOG,
  SLIDE_TEMPLATE_LIBRARY,
  estimateSlideSpeakingSeconds,
  analyzeSlideWordDensity,
  findAndReplaceInDeck,
  buildAutoAgendaSlide,
  buildAutoSummarySlide,
  formatDeckAsMarkdown,
  exportExecutiveHandoutHtml,
  loadSavedBrandKits,
  saveBrandKit,
  handoffPresentationTo
};

if (typeof window !== 'undefined') {
  window.ArixPPTStudio = ArixPPTStudio;
}
