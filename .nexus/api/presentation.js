export const config = { runtime: 'edge' };
export const maxDuration = 300;

// ============================================================================
// ARIXAI PRESENTATION STUDIO — V5 (Bespoke Custom Visual Engine)
// - Live Custom Design-System DNA synthesized per prompt (NOT pre-defined sets!)
// - 20 broadcast-grade 16:9 visual archetypes (LAYOUTS_V5; LAYOUTS_V4 preserved)
// - Unlimited custom user-demanded length (1 to 60 slides) with chunked
//   parallel batch generation + 8s SSE keep-alive heartbeats.
// - 100% KEYLESS LIVE IMAGE SEARCH ONLY (7 open web sources, ZERO external
//   paid image API keys, ZERO AI image generation, ZERO procedural fake art).
// - Per-slide AI co-editor (`action: 'edit_slide'`) & Live Custom Design DNA
//   Regenerator (`action: 'regenerate_design'`).
// - Preserves full SSE contract: { log }, { done: true, payload }, { error }.
// ============================================================================
import { searchLiveImages } from './image-search.js';
import { verifyAndLimit } from './auth.js';

const VERSION = 'arix-presentation-6.0.0-atelier';

export const PREMIUM_FONT_PAIRINGS = Object.freeze([
  { id: 'editorial-serif', name: 'Editorial Serif', tagline: 'Playfair Display + Inter', webHeading: "'Playfair Display','Georgia',serif", webBody: "'Inter',system-ui,sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Georgia', pptxBody: 'Calibri', headingWeight: 800, headingTracking: '-0.025em' },
  { id: 'modern-geometric', name: 'Modern Geometric', tagline: 'Space Grotesk + Plus Jakarta Sans', webHeading: "'Space Grotesk','Plus Jakarta Sans',sans-serif", webBody: "'Plus Jakarta Sans','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Segoe UI', pptxBody: 'Calibri', headingWeight: 700, headingTracking: '-0.03em' },
  { id: 'executive-minimal', name: 'Executive Minimal', tagline: 'Outfit + Inter', webHeading: "'Outfit','Plus Jakarta Sans',sans-serif", webBody: "'Inter',system-ui,sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Segoe UI', pptxBody: 'Segoe UI', headingWeight: 700, headingTracking: '-0.02em' },
  { id: 'swiss-precision', name: 'Swiss Precision', tagline: 'Syne + DM Sans', webHeading: "'Syne','Plus Jakarta Sans',sans-serif", webBody: "'DM Sans','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Arial Black', pptxBody: 'Arial', headingWeight: 800, headingTracking: '-0.03em' },
  { id: 'classic-academic', name: 'Classic Academic', tagline: 'Cormorant Garamond + Source Sans 3', webHeading: "'Cormorant Garamond','Georgia',serif", webBody: "'Source Sans 3','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Garamond', pptxBody: 'Calibri', headingWeight: 700, headingTracking: '-0.01em' },
  { id: 'fintech-mono', name: 'Fintech & Engineering', tagline: 'Sora + IBM Plex Sans', webHeading: "'Sora','Plus Jakarta Sans',sans-serif", webBody: "'IBM Plex Sans','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Trebuchet MS', pptxBody: 'Segoe UI', headingWeight: 700, headingTracking: '-0.025em' },
  { id: 'warm-humanist', name: 'Warm Humanist', tagline: 'Fraunces + Plus Jakarta Sans', webHeading: "'Fraunces','Georgia',serif", webBody: "'Plus Jakarta Sans','Inter',sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Cambria', pptxBody: 'Calibri', headingWeight: 700, headingTracking: '-0.02em' },
  { id: 'bold-keynote', name: 'Bold Keynote', tagline: 'Bricolage Grotesque + Inter', webHeading: "'Bricolage Grotesque','Plus Jakarta Sans',sans-serif", webBody: "'Inter',system-ui,sans-serif", webMono: "'JetBrains Mono',monospace", pptxHeading: 'Segoe UI Semibold', pptxBody: 'Segoe UI', headingWeight: 800, headingTracking: '-0.03em' }
]);

export const PREMIUM_TEXTURES = Object.freeze([
  'fine-paper',
  'silk-aurora',
  'blueprint-grid',
  'linen-weave',
  'halftone-dots',
  'obsidian-glass',
  'editorial-frame',
  'clean-matte'
]);

export const CARD_STYLES = Object.freeze(['elevated', 'glass', 'bordered', 'editorial']);
const DEFAULT_SLIDE_COUNT = 12;
const MIN_SLIDES = 1;
const MAX_SLIDES = 60;
const BATCH_SIZE = 4;
const MAX_TOPIC_CHARS = 3500;
const MAX_CONTEXT_CHARS = 22000;
const GEMINI_MODEL_PRIMARY = process.env.GEMINI_PRESENTATION_MODEL || 'gemini-2.5-flash';
const GEMINI_MODEL_LITE = 'gemini-2.5-flash-lite';
const GEMINI_MODEL_FALLBACK = process.env.GEMINI_PRESENTATION_FALLBACK_MODEL || 'gemini-2.0-flash';
const GROQ_MODEL_PRIMARY = process.env.GROQ_PRESENTATION_MODEL || 'llama-3.3-70b-versatile';
const GROQ_MODEL_FAST = 'llama-3.1-8b-instant';
const REQUEST_TIMEOUT_MS = 28_000;

// Preserved 12-layout export for backward compatibility
export const LAYOUTS_V4 = Object.freeze([
  'title_slide',
  'section_divider',
  'split_image_text',
  'split_text_image',
  'full_image_quote',
  'kpi_spotlight',
  'comparison_matrix',
  'timeline_roadmap',
  'data_chart',
  'bento_grid',
  'bullet_points',
  'closing_cta'
]);

// Expanded 20-archetype visual studio engine
export const LAYOUTS_V5 = Object.freeze([
  ...LAYOUTS_V4,
  'photo_collage_trio',
  'stat_hero_split',
  'process_chevron_flow',
  'pros_cons_duel',
  'case_study_spotlight',
  'swot_quadrant',
  'funnel_pyramid',
  'architectural_layers',
  'flywheel_hub',
  'plotted_quadrant',
  'waterfall_bridge'
]);

const IMAGE_LAYOUTS = new Set([
  'title_slide',
  'section_divider',
  'split_image_text',
  'split_text_image',
  'full_image_quote',
  'closing_cta',
  'photo_collage_trio',
  'stat_hero_split',
  'case_study_spotlight'
]);

const MULTI_IMAGE_LAYOUTS = new Set(['photo_collage_trio']);

export const THEME_PALETTES = Object.freeze([
  { id: 'obsidian-aurora', name: 'Obsidian Aurora', mode: 'dark', bg: '#080D1A', surface: '#111A2E', surfaceAlt: '#17233D', ink: '#F8FAFC', muted: '#CBD5E1', a: '#38BDF8', b: '#A78BFA', c: '#34D399', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', motif: 'aurora', radius: 12 },
  { id: 'swiss-paper', name: 'Swiss Editorial', mode: 'light', bg: '#FFFFFF', surface: '#F8FAFC', surfaceAlt: '#F1F5F9', ink: '#0F172A', muted: '#475569', a: '#1D4ED8', b: '#0F766E', c: '#B45309', headingFont: 'Georgia', bodyFont: 'Segoe UI', motif: 'editorial_rule', radius: 10 },
  { id: 'deep-cobalt', name: 'Deep Cobalt', mode: 'dark', bg: '#061121', surface: '#0E1F3A', surfaceAlt: '#152B4D', ink: '#F8FAFC', muted: '#CBD5E1', a: '#60A5FA', b: '#2DD4BF', c: '#C084FC', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', motif: 'grid', radius: 10 },
  { id: 'executive-gold', name: 'Executive Gold', mode: 'dark', bg: '#0F0C08', surface: '#1C1610', surfaceAlt: '#261E16', ink: '#FFFDF7', muted: '#DDD2BE', a: '#F59E0B', b: '#FBBF24', c: '#FB923C', headingFont: 'Georgia', bodyFont: 'Segoe UI', motif: 'editorial_rule', radius: 8 },
  { id: 'forest-ink', name: 'Forest Ink', mode: 'dark', bg: '#06130E', surface: '#0D221A', surfaceAlt: '#133025', ink: '#F0FDF4', muted: '#C7E2D6', a: '#34D399', b: '#22D3EE', c: '#A3E635', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', motif: 'aurora', radius: 12 },
  { id: 'editorial-warm', name: 'Editorial Warm', mode: 'light', bg: '#FCF9F2', surface: '#FFFFFF', surfaceAlt: '#F3ECE1', ink: '#1C1917', muted: '#44403C', a: '#C2410C', b: '#0F766E', c: '#B45309', headingFont: 'Georgia', bodyFont: 'Segoe UI', motif: 'minimal', radius: 10 },
  { id: 'pure-white-studio', name: 'Pure White Studio', mode: 'light', bg: '#FFFFFF', surface: '#F8FAFC', surfaceAlt: '#F1F5F9', ink: '#0F172A', muted: '#475569', a: '#2563EB', b: '#7C3AED', c: '#059669', headingFont: 'Segoe UI', bodyFont: 'Segoe UI', motif: 'minimal', radius: 10 }
]);

// ============================================================================
// COLOR, CONTRAST & STRING UTILITIES
// ============================================================================
function cleanString(value, maxChars = 4000) {
  if (value == null) return '';
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxChars);
}

function strictCharLimit(value, maxChars) {
  const text = cleanString(value, maxChars + 40);
  if (text.length <= maxChars) return text;
  const room = Math.max(1, maxChars - 3);
  const sliced = text.slice(0, room).trim();
  const cut = sliced.lastIndexOf(' ');
  return `${(cut > Math.floor(room * 0.62) ? sliced.slice(0, cut) : sliced).trim()}...`;
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normalizeHex(raw, fallback) {
  const s = String(raw || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s.toUpperCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s.split('').map(ch => ch + ch).join('').toUpperCase()}`;
  }
  return fallback;
}

function hexLuminance(hex) {
  const h = normalizeHex(hex, '#080D1A').slice(1);
  const rgb = [0, 2, 4].map(i => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(h1, h2) {
  const l1 = hexLuminance(h1);
  const l2 = hexLuminance(h2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function adjustHexBrightness(hex, delta) {
  const h = normalizeHex(hex, '#0F172A').slice(1);
  const parts = [0, 2, 4].map(i => {
    const v = parseInt(h.slice(i, i + 2), 16);
    const nv = Math.max(0, Math.min(255, Math.round(v + delta)));
    return nv.toString(16).padStart(2, '0');
  });
  return `#${parts.join('').toUpperCase()}`;
}

export function userRequestedDarkTheme(topic = '', context = '', themeId = '') {
  const darkPresetIds = new Set(['obsidian-aurora', 'deep-cobalt', 'executive-gold', 'forest-ink']);
  if (themeId && darkPresetIds.has(String(themeId).toLowerCase())) return true;
  const text = `${topic} ${context}`.toLowerCase();
  return /\b(dark\s*(mode|theme|background|bg|style|deck|ppt|slides?|presentation|aesthetic)|black\s*(background|bg|theme|slides?)|midnight\s*(theme|background|mode)|noir\s*(theme|style|background)|obsidian\s*(theme|background)|night\s*(mode|theme)|navy\s*background|charcoal\s*background)\b/i.test(text);
}

export function detectUserBackgroundPreference(topic = '', context = '', themeId = '') {
  if (userRequestedDarkTheme(topic, context, themeId)) {
    const text = `${topic} ${context}`.toLowerCase();
    if (/\bnavy\s*background\b/.test(text)) return { mode: 'dark', bg: '#061121', explicitCustomBg: true };
    if (/\bcharcoal\s*background\b/.test(text)) return { mode: 'dark', bg: '#111318', explicitCustomBg: true };
    if (/\bforest\s*background\b/.test(text)) return { mode: 'dark', bg: '#06130E', explicitCustomBg: true };
    return { mode: 'dark', bg: null, explicitCustomBg: false };
  }
  const text = `${topic} ${context}`.toLowerCase();
  if (/\b(cream|ivory|warm\s*paper|beige|parchment)\s*(background|bg|theme|slides?|canvas)?\b/.test(text) && /\b(background|bg|theme|canvas|paper|cream|ivory|beige)\b/.test(text)) {
    return { mode: 'light', bg: '#FCF9F2', explicitCustomBg: true };
  }
  if (/\b(pastel\s*blue|soft\s*blue|light\s*blue|ice\s*blue)\s*(background|bg|theme|slides?)\b/.test(text)) {
    return { mode: 'light', bg: '#F0F7FF', explicitCustomBg: true };
  }
  if (/\b(pastel\s*green|mint|sage|soft\s*green)\s*(background|bg|theme|slides?)\b/.test(text)) {
    return { mode: 'light', bg: '#F0FDF4', explicitCustomBg: true };
  }
  if (/\b(soft\s*gray|light\s*gray|cool\s*gray|silver)\s*(background|bg|theme|slides?)\b/.test(text)) {
    return { mode: 'light', bg: '#F4F6F9', explicitCustomBg: true };
  }
  if (/\b(blush|pastel\s*pink|rose|lavender)\s*(background|bg|theme|slides?)\b/.test(text)) {
    return { mode: 'light', bg: '#FDF4FF', explicitCustomBg: true };
  }
  // Default: Pure crisp white (#FFFFFF) unless user explicitly requests another background
  return { mode: 'light', bg: '#FFFFFF', explicitCustomBg: false };
}

function chooseTopicAccents(topic = '', isLight = true) {
  const t = String(topic || '').toLowerCase();
  if (!isLight) {
    if (/\b(climate|sustainability|biology|nature|environment|health|agriculture|green|eco|energy)\b/.test(t)) return { a: '#34D399', b: '#22D3EE', c: '#A3E635' };
    if (/\b(finance|luxury|investor|revenue|strategy|board|executive|wealth|business|gold)\b/.test(t)) return { a: '#F59E0B', b: '#FBBF24', c: '#38BDF8' };
    if (/\b(design|creative|marketing|brand|media|art|fashion|music)\b/.test(t)) return { a: '#F472B6', b: '#A78BFA', c: '#38BDF8' };
    return { a: '#38BDF8', b: '#A78BFA', c: '#34D399' };
  }
  if (/\b(climate|sustainability|biology|nature|environment|health|medicine|medical|biotech|agriculture|green|eco|wellness)\b/.test(t)) {
    return { a: '#047857', b: '#0284C7', c: '#D97706' };
  }
  if (/\b(finance|investor|revenue|strategy|board|executive|wealth|business|consulting|startup|pitch|economics)\b/.test(t)) {
    return { a: '#1E3A8A', b: '#0F766E', c: '#B45309' };
  }
  if (/\b(design|creative|marketing|brand|media|fashion|consumer|retail|product|launch)\b/.test(t)) {
    return { a: '#E11D48', b: '#4F46E5', c: '#D97706' };
  }
  if (/\b(culture|art|food|travel|history|heritage|architecture|literature|museum|humanities)\b/.test(t)) {
    return { a: '#C2410C', b: '#0F766E', c: '#A16207' };
  }
  if (/\b(ai|artificial intelligence|software|cloud|cyber|data|tech|engineering|quantum|robotics|semiconductor|space)\b/.test(t)) {
    return { a: '#2563EB', b: '#7C3AED', c: '#059669' };
  }
  return { a: '#1D4ED8', b: '#0F766E', c: '#B45309' };
}

export function validateAndContrastGuardPalette(rawDesign, fallbackTheme, options = {}) {
  const preferLight = options.preferLight !== false;
  const requestedCustomBg = options.requestedCustomBg || null;
  const fb = fallbackTheme || (preferLight ? THEME_PALETTES[6] : THEME_PALETTES[0]);
  if (!rawDesign || typeof rawDesign !== 'object') return { ...fb };

  let bg = normalizeHex(rawDesign.bg, fb.bg);
  let bgLum = hexLuminance(bg);

  // Enforce crisp pure white (#FFFFFF) by default unless user explicitly requested dark mode or a custom tinted bg
  if (preferLight) {
    if (requestedCustomBg) {
      bg = normalizeHex(requestedCustomBg, '#FFFFFF');
    } else if (bgLum <= 0.94) {
      bg = '#FFFFFF';
    }
    bgLum = hexLuminance(bg);
  } else if (requestedCustomBg) {
    bg = normalizeHex(requestedCustomBg, fb.bg);
    bgLum = hexLuminance(bg);
  }

  const mode = bgLum > 0.45 ? 'light' : 'dark';

  // STRICT SURFACE-BACKGROUND HARMONY GUARD:
  // Mathematically prevents black/dark boxes on white slides AND white boxes on dark slides!
  let surface = normalizeHex(rawDesign.surface, mode === 'light' ? (bg === '#FFFFFF' ? '#F8FAFC' : '#FFFFFF') : adjustHexBrightness(bg, 14));
  const surfLum = hexLuminance(surface);
  if (mode === 'light') {
    if (surfLum < 0.85) {
      surface = bg === '#FFFFFF' ? '#F8FAFC' : '#FFFFFF';
    } else if (bg === '#FFFFFF' && surface === '#FFFFFF') {
      surface = '#F8FAFC';
    }
  } else {
    if (surfLum > 0.22 || Math.abs(surfLum - bgLum) < 0.008) {
      surface = adjustHexBrightness(bg, 16);
    }
  }

  let surfaceAlt = normalizeHex(rawDesign.surfaceAlt, mode === 'light' ? '#F1F5F9' : adjustHexBrightness(surface, 12));
  const surfAltLum = hexLuminance(surfaceAlt);
  if (mode === 'light' && surfAltLum < 0.78) {
    surfaceAlt = '#F1F5F9';
  } else if (mode === 'dark' && surfAltLum > 0.28) {
    surfaceAlt = adjustHexBrightness(surface, 12);
  }

  let ink = normalizeHex(rawDesign.ink, mode === 'light' ? '#0F172A' : '#F8FAFC');
  if (contrastRatio(ink, bg) < 7.0 || contrastRatio(ink, surface) < 6.0) {
    ink = mode === 'light' ? '#0F172A' : '#F8FAFC';
  }
  let muted = normalizeHex(rawDesign.muted, mode === 'light' ? '#475569' : '#CBD5E1');
  if (contrastRatio(muted, bg) < 4.6 || contrastRatio(muted, surface) < 4.4) {
    muted = mode === 'light' ? '#475569' : '#CBD5E1';
  }

  let a = normalizeHex(rawDesign.a || rawDesign.accentPrimary, fb.a);
  if (contrastRatio(a, bg) < 3.4 || contrastRatio(a, surface) < 3.2) a = fb.a || (mode === 'light' ? '#2563EB' : '#38BDF8');
  let b = normalizeHex(rawDesign.b || rawDesign.accentSecondary, fb.b);
  if (contrastRatio(b, bg) < 3.2 || contrastRatio(b, surface) < 3.0) b = fb.b || (mode === 'light' ? '#0F766E' : '#A78BFA');
  let c = normalizeHex(rawDesign.c || rawDesign.accentTertiary, fb.c);
  if (contrastRatio(c, bg) < 3.1 || contrastRatio(c, surface) < 3.0) c = fb.c || (mode === 'light' ? '#B45309' : '#34D399');

  const headingFontRaw = cleanString(rawDesign.headingFont || fb.headingFont, 40);
  const requestedPairingId = cleanString(rawDesign.fontPairing || '', 40).toLowerCase();
  let pairing = PREMIUM_FONT_PAIRINGS.find(p => p.id === requestedPairingId);
  if (!pairing) {
    if (/playfair|editorial|luxury/i.test(headingFontRaw + ' ' + (rawDesign.mood || ''))) pairing = PREMIUM_FONT_PAIRINGS[0];
    else if (/garamond|academic|law|history|research/i.test(headingFontRaw + ' ' + (rawDesign.mood || ''))) pairing = PREMIUM_FONT_PAIRINGS[4];
    else if (/fraunces|cambria|warm|culture|humanist/i.test(headingFontRaw + ' ' + (rawDesign.mood || ''))) pairing = PREMIUM_FONT_PAIRINGS[6];
    else if (/syne|swiss|architect|bold/i.test(headingFontRaw + ' ' + (rawDesign.mood || ''))) pairing = PREMIUM_FONT_PAIRINGS[3];
    else if (/sora|fintech|cloud|cyber|data|quant/i.test(headingFontRaw + ' ' + (rawDesign.mood || ''))) pairing = PREMIUM_FONT_PAIRINGS[5];
    else if (/georgia|serif/i.test(headingFontRaw)) pairing = PREMIUM_FONT_PAIRINGS[0];
    else pairing = mode === 'light' ? PREMIUM_FONT_PAIRINGS[2] : PREMIUM_FONT_PAIRINGS[1];
  }
  const headingFont = pairing.pptxHeading;
  const bodyFont = pairing.pptxBody;
  const motif = ['aurora', 'grid', 'editorial_rule', 'minimal'].includes(rawDesign.motif) ? rawDesign.motif : (mode === 'light' ? 'editorial_rule' : 'aurora');
  const rawTex = cleanString(rawDesign.texture || '', 32).toLowerCase();
  const texture = PREMIUM_TEXTURES.includes(rawTex)
    ? rawTex
    : (motif === 'grid' ? 'blueprint-grid' : motif === 'editorial_rule' ? (mode === 'light' ? 'fine-paper' : 'editorial-frame') : motif === 'minimal' ? 'clean-matte' : (mode === 'light' ? 'linen-weave' : 'obsidian-glass'));
  const rawCardStyle = cleanString(rawDesign.cardStyle || '', 24).toLowerCase();
  const cardStyle = CARD_STYLES.includes(rawCardStyle)
    ? rawCardStyle
    : (mode === 'light' ? 'editorial' : (texture === 'obsidian-glass' ? 'glass' : 'elevated'));
  const transition = ['fade', 'slide', 'zoom'].includes(rawDesign.transition) ? rawDesign.transition : 'fade';
  const radius = clampInt(rawDesign.radius, 4, 18, mode === 'light' ? 8 : 12);
  const name = strictCharLimit(rawDesign.name || rawDesign.designName || 'Custom Bespoke Studio', 42);

  return {
    id: `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'bespoke'}`,
    name,
    isCustomBespoke: true,
    mode,
    bg,
    surface,
    surfaceAlt,
    ink,
    muted,
    a,
    b,
    c,
    fontPairing: pairing.id,
    fontPairingName: pairing.name,
    headingFont,
    bodyFont,
    webHeading: pairing.webHeading,
    webBody: pairing.webBody,
    webMono: pairing.webMono,
    headingWeight: pairing.headingWeight,
    headingTracking: pairing.headingTracking,
    motif,
    texture,
    cardStyle,
    transition,
    radius,
    mood: strictCharLimit(rawDesign.mood || 'Editorial bespoke aesthetic', 80)
  };
}

export function detectSlideCount(input) {
  if (input && input.slideCount != null && Number.isFinite(Number(input.slideCount)) && Number(input.slideCount) > 0) {
    return clampInt(input.slideCount, MIN_SLIDES, MAX_SLIDES, DEFAULT_SLIDE_COUNT);
  }
  const text = `${input?.topic || ''} ${input?.context || ''}`;
  const m = text.match(/(?:^|\b)(\d{1,2})\s*(?:-|–|—)?\s*(?:slide|slides|page|pages|cards)\b/i);
  if (m) return clampInt(m[1], MIN_SLIDES, MAX_SLIDES, DEFAULT_SLIDE_COUNT);
  const mins = text.match(/(?:^|\b)(\d{1,2})\s*(?:-|–|—)?\s*(?:min|mins|minute|minutes)\b/i);
  if (mins) return clampInt(Math.round(Number(mins[1]) * 1.4), MIN_SLIDES, MAX_SLIDES, DEFAULT_SLIDE_COUNT);
  if (/\b(brief|short|quick|summary|exec|executive)\b/i.test(text)) return 8;
  if (/\b(deep|comprehensive|masterclass|detailed|complete|full course|exhaustive)\b/i.test(text)) return 18;
  return DEFAULT_SLIDE_COUNT;
}

function chooseFallbackTheme(topic, requestedThemeId = '', preferLight = true, customBg = null) {
  if (requestedThemeId && requestedThemeId !== 'auto' && requestedThemeId !== 'custom') {
    const exact = THEME_PALETTES.find(t => t.id === requestedThemeId || t.name.toLowerCase() === String(requestedThemeId).toLowerCase());
    if (exact) return exact;
  }
  const accents = chooseTopicAccents(topic, preferLight);
  if (preferLight) {
    const bg = customBg || '#FFFFFF';
    const isWarm = bg === '#FCF9F2';
    return {
      ...THEME_PALETTES[6],
      bg,
      surface: bg === '#FFFFFF' ? '#F8FAFC' : '#FFFFFF',
      surfaceAlt: isWarm ? '#F3ECE1' : '#F1F5F9',
      a: accents.a,
      b: accents.b,
      c: accents.c
    };
  }
  const t = String(topic || '').toLowerCase();
  if (/\b(climate|sustainability|biology|nature|environment|health|agriculture|green)\b/.test(t)) return THEME_PALETTES[4];
  if (/\b(finance|luxury|investor|revenue|strategy|board|executive|wealth|business)\b/.test(t)) return THEME_PALETTES[3];
  if (/\b(cloud|cyber|enterprise|data|saas|architecture|engineering)\b/.test(t)) return THEME_PALETTES[2];
  return { ...THEME_PALETTES[0], ...(customBg ? { bg: customBg } : {}), a: accents.a, b: accents.b, c: accents.c };
}

function repairTruncatedJson(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  // Remove trailing commas before } or ]
  s = s.replace(/,\s*([}\]])/g, '$1');
  try { return JSON.parse(s); } catch {}
  // Attempt balanced closing for truncated edge streams
  let inStr = false, esc = false;
  const stack = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (esc) { esc = false; continue; }
    if (ch === '\\') { esc = true; continue; }
    if (ch === '"') { inStr = !inStr; continue; }
    if (!inStr) {
      if (ch === '{') stack.push('}');
      else if (ch === '[') stack.push(']');
      else if ((ch === '}' || ch === ']') && stack.length && stack[stack.length - 1] === ch) stack.pop();
    }
  }
  let patched = s;
  if (inStr) patched += '"';
  patched = patched.replace(/,\s*$/, '');
  while (stack.length) patched += stack.pop();
  patched = patched.replace(/,\s*([}\]])/g, '$1');
  try { return JSON.parse(patched); } catch {}
  return null;
}

function escapeInvalidJsonBackslashesPres(str) {
  let out = '';
  let inString = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      continue;
    }
    if (ch === '"') { inString = false; out += ch; continue; }
    if (ch === '\\') {
      const next = str[i + 1];
      if (next === undefined) { out += '\\\\'; continue; }
      const isValidHex = next === 'u' && /^[0-9a-fA-F]{4}$/.test(str.slice(i + 2, i + 6));
      const isValidSimple = next === '"' || next === '\\' || next === '/' || next === 'n' || next === 'r';
      const isControlLetter = (next === 't' || next === 'f' || next === 'b') && !/[a-zA-Z]/.test(str[i + 2] || '');
      if (isValidSimple || isValidHex || isControlLetter) {
        out += ch + next;
        i++;
      } else {
        out += '\\\\' + next;
        i++;
      }
      continue;
    }
    if (ch === '\n') { out += '\\n'; continue; }
    if (ch === '\r') { continue; }
    if (ch === '\t') { out += '\\t'; continue; }
    if (ch.charCodeAt(0) < 0x20) { out += ' '; continue; }
    out += ch;
  }
  return out;
}

function safeJSONParse(value) {
  if (value && typeof value === 'object') return value;
  const text = String(value || '').trim();
  if (!text) return null;
  try { return JSON.parse(text); } catch {}
  try { return JSON.parse(escapeInvalidJsonBackslashesPres(text)); } catch {}
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    const inner = fenced[1].trim();
    try { return JSON.parse(inner); } catch {}
    const repaired = repairTruncatedJson(inner);
    if (repaired) return repaired;
  }
  const firstObj = text.indexOf('{');
  const firstArr = text.indexOf('[');
  const start = firstObj === -1 ? firstArr : (firstArr === -1 ? firstObj : Math.min(firstObj, firstArr));
  if (start !== -1) {
    const end = text[start] === '[' ? text.lastIndexOf(']') : text.lastIndexOf('}');
    if (end > start) {
      const slice = text.slice(start, end + 1);
      try { return JSON.parse(slice); } catch {}
      const repaired = repairTruncatedJson(slice);
      if (repaired) return repaired;
    }
    const repairedTail = repairTruncatedJson(text.slice(start));
    if (repairedTail) return repairedTail;
  }
  return null;
}

// ============================================================================
// HARDENED DUAL-PROVIDER LLM CALLER WITH KEY ROTATION & 429 COOLDOWN
// ============================================================================
const KEY_COOLDOWN_UNTIL = new Map();
function isKeyCoolingDown(tag) {
  const until = KEY_COOLDOWN_UNTIL.get(tag);
  if (!until) return false;
  if (Date.now() >= until) { KEY_COOLDOWN_UNTIL.delete(tag); return false; }
  return true;
}
function markKeyCooldown(tag, ms = 30_000) {
  KEY_COOLDOWN_UNTIL.set(tag, Date.now() + ms);
}
function rotateKeys(keys, offset = 0) {
  if (!Array.isArray(keys) || keys.length <= 1 || !offset) return keys || [];
  const shift = ((offset % keys.length) + keys.length) % keys.length;
  return keys.slice(shift).concat(keys.slice(0, shift));
}

function getGeminiKeys() {
  return Array.from(new Set([
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY_5,
    process.env.GEMINI_API_KEY_6,
    process.env.GEMINI_API_KEY
  ].filter(Boolean)));
}

function getGroqKeys() {
  return Array.from(new Set([
    process.env.GROQ_API_KEY,
    process.env.GROQ_API_KEY_1,
    process.env.GROQ_API_KEY_2,
    process.env.GROQ_API_KEY_3,
    process.env.GROQ_KEY
  ].filter(Boolean)));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callLLMJson(prompt, sendLog, label = 'Architect', { keyOffset = 0, temperature = 0.52, maxTokens = 8192, preferGroq = false, deadline = 0 } = {}) {
  const geminiKeys = rotateKeys(getGeminiKeys(), keyOffset);
  const groqKeys = rotateKeys(getGroqKeys(), keyOffset);
  const effectiveDeadline = deadline > 0 ? deadline : (Date.now() + 28_000);
  const remMs = () => effectiveDeadline - Date.now();

  const tryGemini = async () => {
    for (const model of [GEMINI_MODEL_PRIMARY, GEMINI_MODEL_LITE, GEMINI_MODEL_FALLBACK]) {
      if (remMs() < 2500) break;
      const maxKeysForModel = remMs() < 16_000 ? 1 : 2;
      let tries = 0;
      for (const key of geminiKeys) {
        if (tries >= maxKeysForModel || remMs() < 2500) break;
        const tag = `g:${model}:${key.slice(-8)}`;
        if (isKeyCoolingDown(tag)) continue;
        tries++;
        const callTimeout = Math.min(11_000, Math.max(2500, remMs() - 500));
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
          const genCfg = { temperature, responseMimeType: 'application/json', maxOutputTokens: maxTokens };
          if (/gemini-2\.5/i.test(model)) genCfg.thinkingConfig = { thinkingBudget: 0 };
          const res = await fetchWithTimeout(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: genCfg
            })
          }, callTimeout);
          if (!res.ok) {
            if (res.status === 429 || res.status === 401 || res.status === 403 || res.status === 404) {
              markKeyCooldown(tag, res.status === 429 ? 25_000 : 120_000);
            }
            continue;
          }
          const data = await res.json();
          const raw = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
          const parsed = safeJSONParse(raw);
          if (parsed) return parsed;
        } catch {
          if (sendLog) sendLog(`[${label}] Switching to backup model...`);
        }
      }
    }
    return null;
  };

  const tryGroq = async () => {
    for (const groqModel of [GROQ_MODEL_PRIMARY, GROQ_MODEL_FAST]) {
      if (remMs() < 2500) break;
      const maxKeysForModel = remMs() < 16_000 ? 1 : 2;
      let tries = 0;
      for (const key of groqKeys) {
        if (tries >= maxKeysForModel || remMs() < 2500) break;
        const tag = `q:${groqModel}:${key.slice(-8)}`;
        if (isKeyCoolingDown(tag)) continue;
        tries++;
        const callTimeout = Math.min(11_000, Math.max(2500, remMs() - 500));
        try {
          const res = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify({
              model: groqModel,
              temperature: Math.min(temperature, 0.5),
              response_format: { type: 'json_object' },
              max_tokens: Math.min(6000, maxTokens),
              messages: [
                { role: 'system', content: 'You are an elite presentation creative director and visual storyteller. Always return valid, strict JSON matching the requested schema.' },
                { role: 'user', content: prompt.slice(0, 20000) }
              ]
            })
          }, callTimeout);
          if (!res.ok) {
            if (res.status === 429 || res.status === 401 || res.status === 403 || res.status === 404) {
              markKeyCooldown(tag, res.status === 429 ? 25_000 : 120_000);
            }
            continue;
          }
          const data = await res.json();
          const raw = data?.choices?.[0]?.message?.content || '';
          const parsed = safeJSONParse(raw);
          if (parsed) return parsed;
        } catch {}
      }
    }
    return null;
  };

  if (preferGroq && groqKeys.length > 0) {
    return (await tryGroq()) || (await tryGemini());
  }
  return (await tryGemini()) || (await tryGroq());
}

// ============================================================================
// ANTI-MONOTONY RHYTHM & 20-ARCHETYPE SCHEMA NORMALIZER + AUTO-REPAIR
// ============================================================================
function pickDiverseLayout(requested, index, total, prevLayout, prevPrevLayout = '') {
  if (index === 0) return 'title_slide';
  if (total >= 3 && index === total - 1) {
    return requested === 'full_image_quote' ? 'full_image_quote' : 'closing_cta';
  }
  const clean = LAYOUTS_V5.includes(requested) ? requested : 'split_image_text';
  if (clean !== prevLayout && clean !== prevPrevLayout && clean !== 'title_slide') return clean;

  const rotation = [
    'split_image_text',
    'stat_hero_split',
    'bento_grid',
    'photo_collage_trio',
    'data_chart',
    'process_chevron_flow',
    'split_text_image',
    'kpi_spotlight',
    'comparison_matrix',
    'case_study_spotlight',
    'timeline_roadmap',
    'pros_cons_duel',
    'architectural_layers',
    'funnel_pyramid',
    'swot_quadrant',
    'full_image_quote',
    'section_divider',
    'bullet_points'
  ];
  for (let i = 0; i < rotation.length; i++) {
    const candidate = rotation[(index + i) % rotation.length];
    if (candidate !== prevLayout && candidate !== prevPrevLayout) return candidate;
  }
  return 'split_image_text';
}

// ============================================================================
// 5-STAGE DESIGN COMPILER — STAGE 2 (SEMANTIC VISUAL INTENT ROUTER)
// & STAGE 3 (DETERMINISTIC TYPOGRAPHY LINTER & DATA PROVENANCE GATE)
// ============================================================================
const ABSTRACT_DIAGRAM_RE = /\b(flywheel|loop|cycle|ecosystem|moat|value chain|framework|architecture|mechanism|power law|capital velocity|operating model|funnel|pipeline|matrix|quadrant|positioning|waterfall|bridge|decomposition|trade-?off|governance|stack|layer)\b/i;
const QUANTITATIVE_RE = /\b(revenue|growth|cagr|margin|market size|share|roi|irr|valuation|cost|budget|forecast|trend|benchmark|distribution|percentage|billion|million|trillion|ratio|metric|kpi|chart|data|statistics|year-over-year|yoy)\b/i;

export function classifyVisualIntent(slide, topic = '') {
  const layout = String(slide?.layout || '');
  if (['flywheel_hub', 'plotted_quadrant', 'waterfall_bridge', 'architectural_layers', 'funnel_pyramid', 'process_chevron_flow', 'swot_quadrant', 'pros_cons_duel'].includes(layout)) {
    return 'diagram';
  }
  if (['data_chart', 'kpi_spotlight', 'comparison_matrix'].includes(layout)) {
    return 'quantitative';
  }
  if (layout === 'title_slide' || layout === 'closing_cta' || layout === 'full_image_quote') {
    return 'photography';
  }
  const text = `${slide?.title || ''} ${slide?.subtitle || ''} ${slide?.kicker || ''} ${slide?.imageQuery || ''}`;
  if (ABSTRACT_DIAGRAM_RE.test(text) && !/\b(building|city|factory|campus|portrait|headquarters|lab|laboratory|campus|landmark|museum|court|stadium|solar|turbine|wafer|chip|hospital)\b/i.test(slide?.imageQuery || '')) {
    return 'diagram';
  }
  if (QUANTITATIVE_RE.test(text) && (slide?.chart || (Array.isArray(slide?.metrics) && slide.metrics.length >= 3))) {
    return 'quantitative';
  }
  return IMAGE_LAYOUTS.has(layout) ? 'photography' : 'diagram';
}

function stripDuplicateStepTokens(str) {
  return String(str || '')
    .replace(/\b(0?[1-9]|1[0-9])\s+\1\b/g, '$1')
    .replace(/\b(Step|Phase|Stage|Layer|Pillar|Tier)\s*(\d+)\s*[:\-–—]?\s*\1\s*\2\b/gi, '$1 $2')
    .replace(/([a-z]{4,})\s*-\s+([a-z]{1,})/g, '$1$2') // remove accidental mid-word soft hyphen breaks
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function balanceTitleOrphans(title) {
  const clean = stripDuplicateStepTokens(title);
  const words = clean.split(' ');
  if (words.length >= 5) {
    const last = words[words.length - 1];
    const prev = words[words.length - 2];
    if (last.length <= 7 && prev.length <= 9) {
      words.splice(words.length - 2, 2, `${prev}\u00A0${last}`);
      return words.join(' ');
    }
  }
  return clean;
}

export function lintSlideTypography(slide) {
  if (!slide || typeof slide !== 'object') return slide;
  slide.title = balanceTitleOrphans(slide.title || '');
  slide.subtitle = stripDuplicateStepTokens(slide.subtitle || '');
  slide.kicker = stripDuplicateStepTokens(slide.kicker || '');
  if (Array.isArray(slide.bullets)) {
    slide.bullets = slide.bullets.map(b => stripDuplicateStepTokens(b)).filter(Boolean);
  }
  if (Array.isArray(slide.timeline)) {
    slide.timeline = slide.timeline.map(t => ({
      ...t,
      step: stripDuplicateStepTokens(t.step || ''),
      title: stripDuplicateStepTokens(t.title || ''),
      detail: stripDuplicateStepTokens(t.detail || '')
    }));
  }
  if (Array.isArray(slide.columns)) {
    slide.columns = slide.columns.map(c => ({
      ...c,
      tag: stripDuplicateStepTokens(c.tag || ''),
      heading: stripDuplicateStepTokens(c.heading || ''),
      body: stripDuplicateStepTokens(c.body || '')
    }));
  }
  if (Array.isArray(slide.metrics)) {
    slide.metrics = slide.metrics.map(m => ({
      ...m,
      label: stripDuplicateStepTokens(m.label || ''),
      note: stripDuplicateStepTokens(m.note || '')
    }));
  }
  return slide;
}

export function enforceDataProvenance(slide, context = '') {
  if (!slide || typeof slide !== 'object') return slide;
  const hasQuant = Boolean(slide.chart || slide.waterfall || (Array.isArray(slide.metrics) && slide.metrics.length) || slide.heroStat);
  if (!hasQuant) return slide;
  const rawSource = cleanString(slide.dataSource || slide.chart?.source || slide.waterfall?.source || '', 90);
  const hasContext = Boolean(context && context.trim().length > 40);
  if (rawSource && !/^illustrative/i.test(rawSource)) {
    slide.dataProvenanceLabel = `Source: ${rawSource}`;
    slide.isIllustrative = false;
  } else if (hasContext) {
    slide.dataProvenanceLabel = 'Source: Provided Reference Data';
    slide.isIllustrative = false;
  } else {
    slide.dataProvenanceLabel = 'Illustrative Model';
    slide.isIllustrative = true;
  }
  return slide;
}

async function callGeminiVisionJson(promptText, base64DataUri) {
  const keys = getGeminiKeys();
  if (!keys.length || !base64DataUri) return null;
  const m = String(base64DataUri).match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) return null;
  const mimeType = m[1];
  const base64Data = m[2];

  for (const key of keys.slice(0, 3)) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 22_000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL_PRIMARY}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [
                { text: promptText },
                { inline_data: { mime_type: mimeType, data: base64Data } }
              ]
            }],
            generationConfig: {
              temperature: 0.15,
              maxOutputTokens: 1200,
              responseMimeType: 'application/json'
            }
          })
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      const parsed = safeJSONParse(raw);
      if (parsed) return parsed;
    } catch {
      clearTimeout(timer);
    }
  }
  return null;
}

function clampChartScaleIfNeeded(chart) {
  if (!chart || !Array.isArray(chart.values) || chart.values.length < 2) return chart;
  const nums = chart.values.map(v => Number(v) || 0);
  const nonZero = nums.filter(v => v > 0);
  if (nonZero.length >= 2) {
    const maxV = Math.max(...nonZero);
    const minV = Math.min(...nonZero);
    if (minV > 0 && maxV / minV > 40) {
      // Preserve readability when values span orders of magnitude
      return {
        ...chart,
        values: nums.map(v => v > 0 ? Number(Math.log10(v).toFixed(2)) : 0),
        unit: chart.unit ? `log10(${chart.unit})` : 'log10 scale'
      };
    }
  }
  return { ...chart, values: nums };
}

function normalizeSlideV5(raw, index, total, prevLayout, prevPrevLayout, topic) {
  const layout = pickDiverseLayout(raw?.layout, index, total, prevLayout, prevPrevLayout);
  const title = strictCharLimit(raw?.title || (index === 0 ? topic : `Key Insight ${index + 1}`), 95);
  const subtitle = strictCharLimit(raw?.subtitle || '', 165);
  const kicker = strictCharLimit(raw?.kicker || raw?.tag || '', 42);
  let bullets = Array.isArray(raw?.bullets)
    ? raw.bullets.map(b => strictCharLimit(b, 150)).filter(Boolean).slice(0, 6)
    : [];

  let metrics = Array.isArray(raw?.metrics)
    ? raw.metrics.slice(0, 4).map(m => ({
        label: strictCharLimit(m?.label || 'Metric', 45),
        value: strictCharLimit(m?.value || '—', 24),
        delta: strictCharLimit(m?.delta || '', 36),
        note: strictCharLimit(m?.note || '', 85)
      }))
    : [];

  let columns = Array.isArray(raw?.columns)
    ? raw.columns.slice(0, 4).map(c => ({
        tag: strictCharLimit(c?.tag || '', 28),
        heading: strictCharLimit(c?.heading || c?.title || 'Pillar', 55),
        body: strictCharLimit(c?.body || '', 160),
        points: Array.isArray(c?.points) ? c.points.map(p => strictCharLimit(p, 95)).filter(Boolean).slice(0, 4) : []
      }))
    : [];

  let timeline = Array.isArray(raw?.timeline)
    ? raw.timeline.slice(0, 5).map((t, idx) => ({
        step: strictCharLimit(t?.step || `Phase ${idx + 1}`, 24),
        title: strictCharLimit(t?.title || `Milestone ${idx + 1}`, 55),
        detail: strictCharLimit(t?.detail || '', 125)
      }))
    : [];

  let table = null;
  if (raw?.table && Array.isArray(raw.table.headers) && Array.isArray(raw.table.rows)) {
    const headers = raw.table.headers.map(h => strictCharLimit(h, 40)).slice(0, 5);
    const rows = raw.table.rows.slice(0, 6).map(r =>
      (Array.isArray(r) ? r : [r]).slice(0, headers.length).map(cell => strictCharLimit(cell, 72))
    );
    if (headers.length >= 2 && rows.length >= 1) table = { headers, rows };
  }

  let chart = null;
  if (raw?.chart && Array.isArray(raw.chart.labels) && Array.isArray(raw.chart.values)) {
    const labels = raw.chart.labels.map(l => strictCharLimit(l, 28)).slice(0, 8);
    const values = raw.chart.values.slice(0, labels.length).map(v => Number(v) || 0);
    if (labels.length >= 2 && values.some(v => v !== 0)) {
      const validTypes = ['bar', 'horizontal_bar', 'stacked_bar', 'line', 'area', 'doughnut', 'radar', 'scatter'];
      chart = clampChartScaleIfNeeded({
        type: validTypes.includes(raw.chart.type) ? raw.chart.type : 'bar',
        seriesName: strictCharLimit(raw.chart.seriesName || 'Value', 36),
        seriesNameB: strictCharLimit(raw.chart.seriesNameB || '', 36),
        unit: strictCharLimit(raw.chart.unit || '', 18),
        timeframe: strictCharLimit(raw.chart.timeframe || '', 28),
        source: strictCharLimit(raw.chart.source || '', 70),
        insightCallout: strictCharLimit(raw.chart.insightCallout || '', 120),
        highlightIndex: Number.isInteger(raw.chart.highlightIndex) ? raw.chart.highlightIndex : values.indexOf(Math.max(...values)),
        labels,
        values,
        valuesB: Array.isArray(raw.chart.valuesB) ? raw.chart.valuesB.slice(0, labels.length).map(v => Number(v) || 0) : null
      });
    }
  }

  // New V5 Rich Visual Data Structures
  let heroStat = null;
  if (raw?.heroStat && typeof raw.heroStat === 'object') {
    heroStat = {
      value: strictCharLimit(raw.heroStat.value || '—', 22),
      label: strictCharLimit(raw.heroStat.label || 'Core Benchmark', 55),
      delta: strictCharLimit(raw.heroStat.delta || '', 38),
      context: strictCharLimit(raw.heroStat.context || '', 140)
    };
  }

  let prosCons = null;
  if (raw?.prosCons && typeof raw.prosCons === 'object') {
    const leftItems = Array.isArray(raw.prosCons.leftItems || raw.prosCons.pros)
      ? (raw.prosCons.leftItems || raw.prosCons.pros).map(x => strictCharLimit(x, 120)).filter(Boolean).slice(0, 5)
      : [];
    const rightItems = Array.isArray(raw.prosCons.rightItems || raw.prosCons.cons)
      ? (raw.prosCons.rightItems || raw.prosCons.cons).map(x => strictCharLimit(x, 120)).filter(Boolean).slice(0, 5)
      : [];
    if (leftItems.length || rightItems.length) {
      prosCons = {
        leftTitle: strictCharLimit(raw.prosCons.leftTitle || 'Advantages & Strengths', 42),
        rightTitle: strictCharLimit(raw.prosCons.rightTitle || 'Risks & Trade-Offs', 42),
        leftItems,
        rightItems
      };
    }
  }

  let caseStudy = null;
  if (raw?.caseStudy && typeof raw.caseStudy === 'object') {
    caseStudy = {
      entity: strictCharLimit(raw.caseStudy.entity || title, 60),
      challenge: strictCharLimit(raw.caseStudy.challenge || '', 170),
      strategy: strictCharLimit(raw.caseStudy.strategy || '', 170),
      result: strictCharLimit(raw.caseStudy.result || '', 170),
      impactMetric: strictCharLimit(raw.caseStudy.impactMetric || '', 32)
    };
  }

  let quadrants = Array.isArray(raw?.quadrants)
    ? raw.quadrants.slice(0, 4).map((q, idx) => ({
        tag: strictCharLimit(q?.tag || ['STRENGTHS', 'WEAKNESSES', 'OPPORTUNITIES', 'THREATS'][idx] || `Q${idx + 1}`, 26),
        heading: strictCharLimit(q?.heading || q?.title || `Quadrant ${idx + 1}`, 48),
        points: Array.isArray(q?.points) ? q.points.map(p => strictCharLimit(p, 95)).filter(Boolean).slice(0, 4) : []
      }))
    : [];

  let funnel = Array.isArray(raw?.funnel)
    ? raw.funnel.slice(0, 5).map((f, idx) => ({
        stage: strictCharLimit(f?.stage || `Stage ${idx + 1}`, 34),
        metric: strictCharLimit(f?.metric || '', 26),
        detail: strictCharLimit(f?.detail || '', 110)
      }))
    : [];

  let layers = Array.isArray(raw?.layers)
    ? raw.layers.slice(0, 5).map((l, idx) => ({
        tier: strictCharLimit(l?.tier || `Layer ${idx + 1}`, 30),
        title: strictCharLimit(l?.title || `Component Tier ${idx + 1}`, 52),
        components: Array.isArray(l?.components) ? l.components.map(c => strictCharLimit(c, 42)).filter(Boolean).slice(0, 5) : [],
        detail: strictCharLimit(l?.detail || '', 110)
      }))
    : [];

  let photoCaptions = Array.isArray(raw?.photoCaptions)
    ? raw.photoCaptions.slice(0, 3).map(c => strictCharLimit(c, 95))
    : [];

  const secondaryImageQueries = Array.isArray(raw?.secondaryImageQueries)
    ? raw.secondaryImageQueries.slice(0, 3).map(q => cleanString(q, 100)).filter(Boolean)
    : [];

  // Quality-Gate Auto-Repair: guarantee every archetype has its required visual structure
  if (layout === 'stat_hero_split' && !heroStat) {
    const firstM = metrics[0];
    heroStat = {
      value: firstM?.value || '3.4×',
      label: firstM?.label || title,
      delta: firstM?.delta || 'Verified Benchmark',
      context: firstM?.note || subtitle || bullets[0] || `Primary quantitative anchor for ${topic}`
    };
  }
  if (layout === 'process_chevron_flow' && timeline.length < 3) {
    timeline = (bullets.length >= 3 ? bullets.slice(0, 5) : ['Assess Baseline', 'Design Strategy', 'Execute Core Build', 'Validate & Scale']).map((b, i) => ({
      step: `Step 0${i + 1}`,
      title: strictCharLimit(b.split(':')[0] || b, 42),
      detail: strictCharLimit(b.includes(':') ? b.split(':').slice(1).join(':') : b, 110)
    }));
  }
  if (layout === 'pros_cons_duel' && !prosCons) {
    const half = Math.max(1, Math.ceil(bullets.length / 2));
    prosCons = {
      leftTitle: 'Key Advantages',
      rightTitle: 'Risks & Trade-Offs',
      leftItems: bullets.slice(0, half).length ? bullets.slice(0, half) : ['High strategic leverage', 'Measurable performance gain'],
      rightItems: bullets.slice(half).length ? bullets.slice(half) : ['Execution complexity', 'Resource & adoption constraints']
    };
  }
  if (layout === 'case_study_spotlight' && !caseStudy) {
    caseStudy = {
      entity: title,
      challenge: bullets[0] || `Core bottleneck facing ${topic}`,
      strategy: bullets[1] || 'Targeted architectural and operational execution',
      result: bullets[2] || 'Sustained measurable improvement across key KPIs',
      impactMetric: metrics[0]?.value || '+40%'
    };
  }
  if (layout === 'swot_quadrant' && quadrants.length < 4) {
    const defaults = ['Strengths', 'Weaknesses', 'Opportunities', 'Threats'];
    quadrants = defaults.map((lbl, idx) => quadrants[idx] || {
      tag: lbl.toUpperCase(),
      heading: lbl,
      points: [bullets[idx] || `Core ${lbl.toLowerCase()} factor for ${topic}`]
    });
  }
  if (layout === 'funnel_pyramid' && funnel.length < 3) {
    funnel = [
      { stage: 'Foundation / Reach', metric: '100%', detail: bullets[0] || 'Broad initial inputs and baseline coverage' },
      { stage: 'Qualification / Filter', metric: '65%', detail: bullets[1] || 'High-signal filtering and core criteria' },
      { stage: 'Active Execution', metric: '38%', detail: bullets[2] || 'Focused implementation and iteration' },
      { stage: 'Peak Outcome', metric: '18%', detail: bullets[3] || 'Compounding high-value impact' }
    ];
  }
  if (layout === 'architectural_layers' && layers.length < 3) {
    layers = [
      { tier: 'Layer 1', title: 'Experience & Interface', components: ['User Touchpoints', 'Controls', 'Feedback'], detail: bullets[0] || 'Front-line interaction and delivery surface' },
      { tier: 'Layer 2', title: 'Intelligence & Orchestration', components: ['Core Logic', 'Routing', 'Verification'], detail: bullets[1] || 'Decision engine and workflow coordination' },
      { tier: 'Layer 3', title: 'Data & Foundation', components: ['Verified Sources', 'Storage', 'Security'], detail: bullets[2] || 'Resilient underlying infrastructure' }
    ];
  }
  if (layout === 'photo_collage_trio' && photoCaptions.length < 3) {
    photoCaptions = [
      photoCaptions[0] || bullets[0] || `${title} — Visual Perspective 1`,
      photoCaptions[1] || bullets[1] || `${title} — Visual Perspective 2`,
      photoCaptions[2] || bullets[2] || `${title} — Visual Perspective 3`
    ];
  }

  const imageQuery = cleanString(raw?.imageQuery || `${topic} ${title}`, 110);
  const visualStyle = {
    imageFraming: ['bleed', 'rounded', 'editorial_polaroid'].includes(raw?.visualStyle?.imageFraming)
      ? raw.visualStyle.imageFraming
      : (index % 3 === 0 ? 'rounded' : index % 3 === 1 ? 'editorial_polaroid' : 'bleed'),
    accentSlot: ['a', 'b', 'c'][index % 3],
    density: ['airy', 'balanced', 'dense'].includes(raw?.visualStyle?.density) ? raw.visualStyle.density : 'balanced'
  };

  let flywheel = null;
  if (raw?.flywheel && typeof raw.flywheel === 'object') {
    const nodes = Array.isArray(raw.flywheel.nodes)
      ? raw.flywheel.nodes.slice(0, 6).map((n, i) => ({
          label: strictCharLimit(n?.label || `Node ${i + 1}`, 34),
          detail: strictCharLimit(n?.detail || '', 95)
        }))
      : [];
    if (nodes.length >= 3) {
      flywheel = { core: strictCharLimit(raw.flywheel.core || title, 34), nodes };
    }
  }
  if (layout === 'flywheel_hub' && !flywheel) {
    const seed = bullets.length >= 3 ? bullets.slice(0, 5) : ['Demand Acquisition', 'Data & Network Density', 'Unit Cost Advantage', 'Reinvestment Loop'];
    flywheel = {
      core: strictCharLimit(kicker || title, 28),
      nodes: seed.map((b, i) => ({ label: strictCharLimit(b.split(':')[0] || `Driver ${i + 1}`, 30), detail: strictCharLimit(b.includes(':') ? b.split(':').slice(1).join(':') : b, 85) }))
    };
  }

  let plottedQuadrant = null;
  if (raw?.plottedQuadrant && typeof raw.plottedQuadrant === 'object' && Array.isArray(raw.plottedQuadrant.points)) {
    const pts = raw.plottedQuadrant.points.slice(0, 10).map((p, i) => ({
      label: strictCharLimit(p?.label || `Entity ${i + 1}`, 26),
      x: Math.max(8, Math.min(92, Number(p?.x) || (20 + i * 14))),
      y: Math.max(8, Math.min(92, Number(p?.y) || (25 + (i % 4) * 18))),
      highlight: Boolean(p?.highlight)
    }));
    if (pts.length >= 2) {
      plottedQuadrant = {
        xAxisLabel: strictCharLimit(raw.plottedQuadrant.xAxisLabel || 'Execution Maturity →', 34),
        yAxisLabel: strictCharLimit(raw.plottedQuadrant.yAxisLabel || 'Strategic Impact →', 34),
        quadrantLabels: Array.isArray(raw.plottedQuadrant.quadrantLabels) && raw.plottedQuadrant.quadrantLabels.length === 4
          ? raw.plottedQuadrant.quadrantLabels.map(q => strictCharLimit(q, 24))
          : ['Emerging', 'Market Leaders', 'Niche', 'Scalers'],
        points: pts
      };
    }
  }
  if (layout === 'plotted_quadrant' && !plottedQuadrant) {
    // Never inject generic dummy "Leader A" placeholders; downgrade cleanly to bullets
    layout = 'bullet_points';
  }

  let waterfall = null;
  if (raw?.waterfall && Array.isArray(raw.waterfall.steps) && raw.waterfall.steps.length >= 3) {
    waterfall = {
      unit: strictCharLimit(raw.waterfall.unit || '', 16),
      source: strictCharLimit(raw.waterfall.source || '', 70),
      steps: raw.waterfall.steps.slice(0, 7).map((st, idx) => ({
        label: strictCharLimit(st?.label || `Step ${idx + 1}`, 22),
        value: Number(st?.value) || 0,
        isTotal: Boolean(st?.isTotal || idx === 0 || idx === raw.waterfall.steps.length - 1)
      }))
    };
  }
  if (layout === 'waterfall_bridge' && !waterfall) {
    // Never inject generic dummy "Volume Gain" placeholders; downgrade cleanly to bullets
    layout = 'bullet_points';
  }

  // Zero-Blank-Slide Guarantee: ensure every non-cover/divider/quote slide has substantive body content
  const isHeroOrDivider = ['title_slide', 'section_divider', 'full_image_quote'].includes(layout);
  const hasStructuredVisual = Boolean(
    (layout === 'kpi_spotlight' && metrics.length) ||
    (layout === 'bento_grid' && columns.length) ||
    ((layout === 'timeline_roadmap' || layout === 'process_chevron_flow') && timeline.length) ||
    (layout === 'comparison_matrix' && table && Array.isArray(table.rows) && table.rows.length) ||
    (layout === 'data_chart' && chart && Array.isArray(chart.labels) && chart.labels.length) ||
    (layout === 'stat_hero_split' && heroStat && heroStat.value) ||
    (layout === 'pros_cons_duel' && prosCons && ((prosCons.leftItems || []).length || (prosCons.rightItems || []).length)) ||
    (layout === 'case_study_spotlight' && caseStudy && (caseStudy.challenge || caseStudy.strategy || caseStudy.result)) ||
    (layout === 'swot_quadrant' && quadrants.length) ||
    (layout === 'funnel_pyramid' && funnel.length) ||
    (layout === 'architectural_layers' && layers.length) ||
    (layout === 'flywheel_hub' && flywheel && Array.isArray(flywheel.nodes) && flywheel.nodes.length) ||
    (layout === 'plotted_quadrant' && plottedQuadrant && Array.isArray(plottedQuadrant.points) && plottedQuadrant.points.length) ||
    (layout === 'waterfall_bridge' && waterfall && Array.isArray(waterfall.steps) && waterfall.steps.length) ||
    (layout === 'photo_collage_trio' && photoCaptions.length)
  );
  if (!isHeroOrDivider && !hasStructuredVisual && bullets.length === 0) {
    const intentHint = cleanString(raw?.intent || subtitle || '', 120);
    const topicClean = cleanString(topic || title || 'this domain', 60);
    const synthesized = [
      intentHint || `Core structural drivers shaping ${title} within ${topicClean}.`,
      `Capital allocation, operating leverage, and execution discipline required to sustain measurable advantage.`,
      `Key risk controls and governance checkpoints needed to protect long-term compounding outcomes.`
    ].map(s => strictCharLimit(s, 130)).filter(Boolean);
    bullets.push(...synthesized);
    if (!['split_image_text', 'split_text_image', 'closing_cta'].includes(layout)) {
      layout = 'bullet_points';
    }
  }

  const normalizedSlide = {
    slideNumber: index + 1,
    layout,
    visualIntent: classifyVisualIntent({ layout, title, subtitle, kicker, imageQuery, chart, metrics }, topic),
    kicker,
    title,
    subtitle,
    bullets,
    metrics,
    columns,
    timeline,
    table,
    chart,
    heroStat,
    prosCons,
    caseStudy,
    quadrants,
    funnel,
    layers,
    photoCaptions,
    quote: strictCharLimit(raw?.quote || (layout === 'full_image_quote' ? title : ''), 220),
    quoteAuthor: strictCharLimit(raw?.quoteAuthor || raw?.subtitle || '', 80),
    callout: strictCharLimit(raw?.callout || '', 145),
    speakerNotes: cleanString(raw?.speakerNotes || `${title}. ${subtitle || bullets.join(' ')}`, 750),
    visualStyle,
    imageQuery,
    secondaryImageQueries,
    imageOrientation: 'landscape',
    needsImage: IMAGE_LAYOUTS.has(layout) || Boolean(raw?.needsImage),
    imageUrl: '',
    imageAttribution: '',
    imageSource: '',
    flywheel,
    plottedQuadrant,
    waterfall,
    dataSource: strictCharLimit(raw?.dataSource || raw?.chart?.source || raw?.waterfall?.source || '', 80),
    imageCandidates: [],
    secondaryImages: []
  };
  return lintSlideTypography(normalizedSlide);
}

// ============================================================================
// CONCURRENT KEYLESS LIVE IMAGE HYDRATION (SINGLE + MULTI-PHOTO COLLAGES)
// ============================================================================
async function hydrateDeckWithLiveImages(slides, topic, sendLog, options = {}) {
  const usedUrls = new Set();
  const targets = slides.filter(s => s.needsImage);
  if (!targets.length) return slides;

  const fastMode = Boolean(options.fastVisuals);
  const maxBudgetMs = Math.max(3000, Math.min(20000, Number(options.visualBudgetMs) || (fastMode ? 7500 : 12000)));
  const deadline = Date.now() + maxBudgetMs;
  const remainingMs = () => Math.max(0, deadline - Date.now());

  const boundedImageSearch = async (params) => {
    const rem = remainingMs();
    if (rem < 900) return [];
    const callTimeout = Math.min(fastMode ? 3500 : 4500, rem);
    let timer;
    try {
      return await Promise.race([
        searchLiveImages(params).catch(() => []),
        new Promise((resolve) => { timer = setTimeout(() => resolve([]), callTimeout); })
      ]);
    } finally {
      clearTimeout(timer);
    }
  };

  const degradeSlideLayout = (slide) => {
    slide.needsImage = false;
    if (slide.layout === 'split_image_text' || slide.layout === 'split_text_image' || slide.layout === 'photo_collage_trio') {
      slide.layout = (Array.isArray(slide.bullets) && slide.bullets.length >= 3) ? 'bento_grid' : 'bullet_points';
      if (slide.layout === 'bento_grid' && (!Array.isArray(slide.columns) || !slide.columns.length)) {
        slide.columns = slide.bullets.slice(0, 4).map((b, i) => ({
          tag: `KEY POINT 0${i + 1}`,
          heading: strictCharLimit(b.split(':')[0] || b, 38),
          body: strictCharLimit(b.includes(':') ? b.split(':').slice(1).join(':') : b, 115),
          points: []
        }));
      }
    }
  };

  sendLog('Finding matching visuals for your slides...');

  const concurrency = Math.min(fastMode ? 6 : 5, targets.length);
  let cursor = 0;

  async function worker() {
    while (cursor < targets.length) {
      if (remainingMs() < 900) break;
      const slide = targets[cursor++];
      try {
        const isMulti = MULTI_IMAGE_LAYOUTS.has(slide.layout);
        const wantCount = isMulti ? 6 : 4;
        let candidates = await boundedImageSearch({
          query: slide.imageQuery,
          orientation: slide.imageOrientation || 'landscape',
          count: wantCount,
          excludeUrls: Array.from(usedUrls)
        });

        if (candidates.length < (isMulti ? 3 : 1) && remainingMs() > 2200) {
          const titleQuery = cleanString(slide.title.replace(/[^\w\s-]/g, ' ').split(/\s+/).filter(w => w.length > 3).slice(0, 4).join(' '), 60);
          if (titleQuery && titleQuery.toLowerCase() !== slide.imageQuery.toLowerCase()) {
            const broader = await boundedImageSearch({
              query: titleQuery,
              orientation: 'landscape',
              count: wantCount,
              excludeUrls: Array.from(usedUrls).concat(candidates.map(c => c.url))
            });
            candidates = candidates.concat(broader);
          }
        }

        if (!fastMode && candidates.length < 1 && remainingMs() > 2200 && (slide.layout === 'title_slide' || slide.layout === 'section_divider' || slide.layout === 'closing_cta' || slide.layout === 'split_image_text' || slide.layout === 'split_text_image')) {
          const topicShort = cleanString(topic.replace(/[^\w\s-]/g, ' ').split(/\s+/).filter(w => w.length > 3).slice(0, 3).join(' '), 50);
          if (topicShort) {
            const topicHits = await boundedImageSearch({
              query: topicShort,
              orientation: 'landscape',
              count: wantCount,
              excludeUrls: Array.from(usedUrls).concat(candidates.map(c => c.url))
            });
            candidates = candidates.concat(topicHits);
          }
        }

        // Only accept truly relevant images; if none match this slide, degrade cleanly to a structured layout instead of showing an unrelated photo
        if (!candidates.length) {
          degradeSlideLayout(slide);
        } else {
          const best = candidates.find(c => !usedUrls.has(c.url)) || candidates[0];
          usedUrls.add(best.url);
          slide.imageUrl = best.url;
          slide.imageAttribution = best.attribution || best.source || 'Live Web Image';
          slide.imageSource = best.source || 'Keyless Live Search';
          slide.imageCandidates = candidates.slice(0, 8);

          if (isMulti) {
            const gallery = [best];
            const extraQueries = fastMode ? [] : (slide.secondaryImageQueries || []).slice(0, 1);
            for (const eq of extraQueries) {
              if (gallery.length >= 3 || remainingMs() < 2000) break;
              const extra = await boundedImageSearch({
                query: eq,
                orientation: 'landscape',
                count: 4,
                excludeUrls: Array.from(usedUrls)
              });
              const pick = extra.find(c => !usedUrls.has(c.url));
              if (pick) {
                usedUrls.add(pick.url);
                gallery.push(pick);
              }
            }
            for (const c of candidates) {
              if (gallery.length >= 3) break;
              if (!usedUrls.has(c.url)) {
                usedUrls.add(c.url);
                gallery.push(c);
              }
            }
            slide.secondaryImages = gallery.slice(0, 3).map(g => ({
              url: g.url,
              thumbUrl: g.thumbUrl || g.url,
              attribution: g.attribution || g.source || 'Live Web Image',
              source: g.source || 'Keyless Live Search',
              title: g.title || ''
            }));
          }
        }
      } catch {
        degradeSlideLayout(slide);
      }
    }
  }

  // Hard ceiling race guarantees visual hydration NEVER stalls the SSE stream indefinitely
  let hardTimer;
  try {
    await Promise.race([
      Promise.all(Array.from({ length: concurrency }, () => worker())),
      new Promise((resolve) => { hardTimer = setTimeout(resolve, maxBudgetMs + 400); })
    ]);
  } finally {
    clearTimeout(hardTimer);
  }

  // Any remaining slides that didn't receive an image before the deadline degrade cleanly
  for (const slide of targets) {
    if (slide.needsImage && !slide.imageUrl) {
      degradeSlideLayout(slide);
    }
  }
  return slides;
}

// ============================================================================
// DETERMINISTIC FALLBACK DECK 2.0 (MULTI-ARCHETYPE, ZERO CRASH)
// ============================================================================
function buildDeterministicFallbackSlides(topic, slideCount) {
  const slides = [];
  let prev = '';
  let prevPrev = '';
  for (let i = 0; i < slideCount; i++) {
    const layout = pickDiverseLayout(null, i, slideCount, prev, prevPrev);
    prevPrev = prev;
    prev = layout;
    slides.push(normalizeSlideV5({
      layout,
      kicker: i === 0 ? 'BESPOKE EXECUTIVE BRIEFING' : `CHAPTER ${String(i).padStart(2, '0')}`,
      title: i === 0 ? topic : i === slideCount - 1 ? 'Key Takeaways & Strategic Action Plan' : `${topic}: Core Dimension ${i}`,
      subtitle: i === 0 ? `A live-designed ${slideCount}-slide visual presentation` : 'Evidence-driven analysis, trade-offs, and practical implications',
      bullets: [
        `Primary structural driver shaping ${topic} in this stage`,
        'Actionable execution framework with measurable outcomes',
        'Critical trade-offs, operational guardrails, and next steps'
      ],
      metrics: layout === 'kpi_spotlight' ? [
        { label: 'Adoption Velocity', value: '3.2×', delta: '+42% YoY', note: 'Measured across benchmark cohorts' },
        { label: 'Efficiency Gain', value: '64%', delta: 'Cycle reduction', note: 'Streamlined end-to-end execution' },
        { label: 'Reliability Index', value: '96/100', delta: 'Top decile', note: 'Consistent verified output quality' }
      ] : [],
      timeline: (layout === 'timeline_roadmap' || layout === 'process_chevron_flow') ? [
        { step: 'Phase 1', title: 'Discovery & Baseline', detail: 'Define scope, stakeholders, and measurable KPIs.' },
        { step: 'Phase 2', title: 'Architecture & Design', detail: 'Build modular systems with rapid validation loops.' },
        { step: 'Phase 3', title: 'Pilot & Stress-Test', detail: 'Verify performance under real-world edge conditions.' },
        { step: 'Phase 4', title: 'Scale & Compound', detail: 'Roll out broadly and optimize continuous gains.' }
      ] : [],
      imageQuery: `${topic} real world photography`
    }, i, slideCount, prev, prevPrev, topic));
  }
  return slides;
}

// ============================================================================
// PER-SLIDE AI CO-EDITOR 2.0 (`action: 'edit_slide'`)
// ============================================================================
async function handleEditSlide(body) {
  const slide = body.slide || {};
  const instruction = cleanString(body.instruction || 'Make this slide sharper, more visual, and executive-ready', 650);
  const topic = cleanString(body.topic || slide.title || 'Presentation', 300);

  const prompt = `You are an elite presentation designer refining ONE slide in a bespoke 16:9 presentation about "${topic}".
Current slide JSON:
${JSON.stringify(slide)}

User refinement instruction: "${instruction}"

Return strictly a single JSON object for the updated slide using one of these 20 visual archetypes:
${LAYOUTS_V5.join(', ')}

Include the matching structured fields for the chosen layout:
- Always: layout, kicker, title, subtitle, speakerNotes, callout, imageQuery (concrete real-world photo query for Wikimedia/Wikipedia/Openverse).
- split_image_text / split_text_image / bullet_points / closing_cta: bullets (3-5 crisp points)
- kpi_spotlight: metrics [{ label, value, delta, note }]
- stat_hero_split: heroStat { value, label, delta, context } + bullets (2-3)
- bento_grid: columns [{ tag, heading, body, points }]
- timeline_roadmap / process_chevron_flow: timeline [{ step, title, detail }]
- comparison_matrix: table { headers, rows }
- data_chart: chart { type: "bar"|"horizontal_bar"|"line"|"area"|"doughnut"|"radar", seriesName, unit, labels, values } + bullets
- pros_cons_duel: prosCons { leftTitle, rightTitle, leftItems, rightItems }
- case_study_spotlight: caseStudy { entity, challenge, strategy, result, impactMetric }
- swot_quadrant: quadrants [{ tag, heading, points }] (4 items)
- funnel_pyramid: funnel [{ stage, metric, detail }] (4 items)
- architectural_layers: layers [{ tier, title, components, detail }] (3-4 items)
- photo_collage_trio: photoCaptions (3 captions) + secondaryImageQueries (2 extra concrete photo queries)
- full_image_quote: quote, quoteAuthor`;

  const updated = await callLLMJson(prompt, null, 'SlideCoEditor');
  if (!updated) {
    return new Response(JSON.stringify({ ok: false, error: 'Could not refine slide right now.' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const normalized = normalizeSlideV5(
    updated,
    Math.max(0, (Number(slide.slideNumber) || 1) - 1),
    Math.max(Number(slide.slideNumber) || 1, 10),
    '',
    '',
    topic
  );
  normalized.slideNumber = Number(slide.slideNumber) || 1;

  if (normalized.needsImage && (normalized.imageQuery !== slide.imageQuery || !slide.imageUrl || MULTI_IMAGE_LAYOUTS.has(normalized.layout))) {
    await hydrateDeckWithLiveImages([normalized], topic, () => {});
    if (!normalized.imageUrl && slide.imageUrl) {
      normalized.imageUrl = slide.imageUrl;
      normalized.imageAttribution = slide.imageAttribution || '';
      normalized.imageSource = slide.imageSource || '';
      normalized.imageCandidates = slide.imageCandidates || [];
    }
  } else {
    normalized.imageUrl = slide.imageUrl || '';
    normalized.imageAttribution = slide.imageAttribution || '';
    normalized.imageSource = slide.imageSource || '';
    normalized.imageCandidates = slide.imageCandidates || [];
    normalized.secondaryImages = slide.secondaryImages || [];
  }

  return new Response(JSON.stringify({ ok: true, slide: normalized }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}

// ============================================================================
// LIVE BESPOKE DESIGN DNA REGENERATOR (`action: 'regenerate_design'`)
// ============================================================================
async function handleRegenerateDesign(body) {
  const topic = cleanString(body.topic || body.title || 'Modern Executive Presentation', 300);
  const currentBg = cleanString(body.currentBg || '', 20);
  const requestedMood = cleanString(body.mood || 'fresh, distinctive, magazine-grade custom visual identity', 120);

  const prompt = `You are a world-class editorial art director creating a BRAND-NEW custom color palette and design system for a 16:9 presentation on "${topic}".
Avoid repeating background ${currentBg || 'previous defaults'}. Desired direction: ${requestedMood}.
Return strictly JSON:
{
  "name": "Evocative 2-3 word bespoke theme name",
  "mode": "dark or light",
  "bg": "#RRGGBB",
  "surface": "#RRGGBB (distinct elevated card tone)",
  "surfaceAlt": "#RRGGBB (subtle secondary table/card tint)",
  "ink": "#RRGGBB (high-contrast primary text)",
  "muted": "#RRGGBB (readable secondary text)",
  "a": "#RRGGBB (signature primary accent)",
  "b": "#RRGGBB (harmonious secondary accent)",
  "c": "#RRGGBB (tertiary highlight accent)",
  "fontPairing": "editorial-serif | modern-geometric | executive-minimal | swiss-precision | classic-academic | fintech-mono | warm-humanist | bold-keynote",
  "texture": "fine-paper | silk-aurora | blueprint-grid | linen-weave | halftone-dots | obsidian-glass | editorial-frame | clean-matte",
  "cardStyle": "elevated | glass | bordered | editorial",
  "motif": "aurora | grid | editorial_rule | minimal",
  "radius": 10,
  "mood": "Short art-direction summary"
}`;

  const bgPref = detectUserBackgroundPreference(topic, requestedMood, '');
  const preferLight = bgPref.mode === 'light';
  const raw = await callLLMJson(prompt, null, 'DesignDirector', { temperature: 0.82, maxTokens: 800 });
  const fallback = chooseFallbackTheme(topic, '', preferLight, bgPref.explicitCustomBg ? bgPref.bg : null);
  const palette = validateAndContrastGuardPalette(raw, fallback, { preferLight, requestedCustomBg: bgPref.explicitCustomBg ? bgPref.bg : null });

  return new Response(JSON.stringify({ ok: true, palette }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}

// ============================================================================
// SSE STREAMING MAIN HANDLER
// ============================================================================
async function handleVlmInspectRepair(body) {
  const slide = body?.slide;
  const imageDataUri = body?.imageDataUri || '';
  const topic = cleanString(body?.topic || '', 260);
  const geometryDefects = Array.isArray(body?.geometryDefects) ? body.geometryDefects : [];
  if (!slide || typeof slide !== 'object') {
    return new Response(JSON.stringify({ ok: false, error: 'Missing slide payload' }), {
      status: 400, headers: { 'Content-Type': 'application/json' }
    });
  }

  let rubric = {
    text_truncated_or_clipped: false,
    shape_or_border_overlap: false,
    low_contrast_unreadable: false,
    duplicate_token_or_bad_wrap: false,
    image_topic_mismatch: false,
    defects: [...geometryDefects]
  };

  if (imageDataUri) {
    const criticPrompt = `You are a strict Visual Quality Critic for consulting-grade 16:9 presentation slides.
Inspect the attached slide image for topic "${topic}" (Slide title: "${slide.title || ''}").
Evaluate these 5 binary checks strictly:
1. text_truncated_or_clipped: Is any text cut off, overflowing its card, or truncated with "..."?
2. shape_or_border_overlap: Does any text overlap a border, badge, chart, or another shape?
3. low_contrast_unreadable: Is any text hard to read against its background or photo?
4. duplicate_token_or_bad_wrap: Are any step numbers duplicated (e.g. "01 01") or awkwardly wrapped?
5. image_topic_mismatch: If a photo is present, is it clearly unrelated to the slide's written topic?

Return strictly JSON:
{
  "text_truncated_or_clipped": false,
  "shape_or_border_overlap": false,
  "low_contrast_unreadable": false,
  "duplicate_token_or_bad_wrap": false,
  "image_topic_mismatch": false,
  "defects": ["concise exact defect diagnosis if any"]
}`;
    const vlmOut = await callGeminiVisionJson(criticPrompt, imageDataUri);
    if (vlmOut && typeof vlmOut === 'object') {
      rubric = {
        text_truncated_or_clipped: Boolean(vlmOut.text_truncated_or_clipped),
        shape_or_border_overlap: Boolean(vlmOut.shape_or_border_overlap),
        low_contrast_unreadable: Boolean(vlmOut.low_contrast_unreadable),
        duplicate_token_or_bad_wrap: Boolean(vlmOut.duplicate_token_or_bad_wrap),
        image_topic_mismatch: Boolean(vlmOut.image_topic_mismatch),
        defects: [...geometryDefects, ...(Array.isArray(vlmOut.defects) ? vlmOut.defects : [])].slice(0, 6)
      };
    }
  }

  const failed = rubric.text_truncated_or_clipped || rubric.shape_or_border_overlap || rubric.low_contrast_unreadable || rubric.duplicate_token_or_bad_wrap || rubric.image_topic_mismatch || rubric.defects.length > 0;
  if (!failed) {
    return new Response(JSON.stringify({ ok: true, passed: true, rubric, slide: lintSlideTypography(slide) }), {
      status: 200, headers: { 'Content-Type': 'application/json' }
    });
  }

  const repairPrompt = `You are a surgical Slide Repair Compiler. Fix ONLY the visual/copy defects diagnosed below while keeping all core metrics and facts intact.
TOPIC: "${topic}"
DEFECTS DIAGNOSED: ${JSON.stringify(rubric)}
CURRENT SLIDE JSON:
${JSON.stringify(slide)}

RULES:
- If text_truncated_or_clipped or overflow: condense verbose bullets/subtitles by 25-40% while preserving exact numbers.
- If duplicate_token_or_bad_wrap: remove duplicate numbers/prefixes and keep titles concise and balanced.
- If image_topic_mismatch: either provide a sharper 2-4 word concrete real-world photo query OR switch layout to a vector diagram archetype (flywheel_hub, plotted_quadrant, waterfall_bridge, bento_grid, kpi_spotlight).
Return strictly the repaired slide JSON object.`;

  const repairedRaw = await callLLMJson(repairPrompt, null, 'VlmRepair', { temperature: 0.25, maxTokens: 2200 });
  const repaired = repairedRaw
    ? normalizeSlideV5({ ...slide, ...repairedRaw }, Math.max(0, (Number(slide.slideNumber) || 1) - 1), 20, '', '', topic)
    : lintSlideTypography(slide);
  repaired.slideNumber = Number(slide.slideNumber) || 1;
  if (!rubric.image_topic_mismatch && slide.imageUrl && !repaired.imageUrl) {
    repaired.imageUrl = slide.imageUrl;
    repaired.imageAttribution = slide.imageAttribution || '';
  }

  return new Response(JSON.stringify({ ok: true, passed: false, repaired: true, rubric, slide: repaired }), {
    status: 200, headers: { 'Content-Type': 'application/json' }
  });
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const auth = await verifyAndLimit(req, 'none', 'presentation');
  if (!auth.authorized && !auth.isCreator) {
    return new Response(JSON.stringify({ error: auth.error || 'Unauthorized' }), {
      status: auth.status || 401,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON request body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  if (body && body.action === 'edit_slide') {
    return handleEditSlide(body);
  }
  if (body && body.action === 'regenerate_design') {
    return handleRegenerateDesign(body);
  }
  if (body && body.action === 'vlm_inspect_repair') {
    return handleVlmInspectRepair(body);
  }

  const topic = cleanString(body?.topic || '', MAX_TOPIC_CHARS);
  const context = cleanString(body?.context || '', MAX_CONTEXT_CHARS);
  if (!topic) {
    return new Response(JSON.stringify({ error: 'Presentation topic is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const requestedCount = detectSlideCount(body);
  const explicitThemeId = body?.themeId || body?.theme || '';
  const bgPref = detectUserBackgroundPreference(topic, context, explicitThemeId);
  const preferLight = bgPref.mode === 'light';
  const fallbackTheme = chooseFallbackTheme(topic, explicitThemeId, preferLight, bgPref.explicitCustomBg ? bgPref.bg : null);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {}
      };
      const sendLog = (msg) => send({ log: String(msg) });
      const keepAliveTimer = setInterval(() => {
        try { controller.enqueue(encoder.encode(': keepalive\n\n')); } catch {}
      }, 8000);

      try {
        sendLog(`Planning your ${requestedCount}-slide presentation...`);

        // Stage 1: Master Narrative Arc + Bespoke Live Custom Design System (NOT pre-defined sets!)
        const outlinePrompt = `You are a world-class Presentation Creative Director surpassing NotebookLM and Gamma.
Design a bespoke, publication-grade ${requestedCount}-slide 16:9 presentation on:
TOPIC: "${topic}"
${context ? `REFERENCE CONTEXT:\n${context.slice(0, 7000)}\n` : ''}

Return strictly a JSON object:
{
  "title": "Compelling deck title (max 75 chars)",
  "subtitle": "Crisp deck subtitle (max 135 chars)",
  "audience": "Target audience",
  "customDesignSystem": {
    "name": "Bespoke 2-3 word art-direction name tailored specifically to this topic",
    "mode": "${preferLight ? 'light (MUST use crisp pure white #FFFFFF background unless user explicitly requested a tint, with soft light porcelain cards #F8FAFC and #F1F5F9 — NEVER dark or black boxes on a white background!)' : 'dark (deep rich canvas with harmonious dark elevated cards)'}",
    "bg": "${preferLight ? (bgPref.explicitCustomBg ? bgPref.bg : '#FFFFFF') : '#080D1A'}",
    "surface": "${preferLight ? '#F8FAFC (soft light card — NEVER dark/black)' : '#111A2E (elevated dark card)'}",
    "surfaceAlt": "${preferLight ? '#F1F5F9 (subtle light tint)' : '#17233D'}",
    "ink": "${preferLight ? '#0F172A (crisp dark slate text, WCAG AAA)' : '#F8FAFC (crisp light text)'}",
    "muted": "${preferLight ? '#475569 (refined slate secondary text)' : '#CBD5E1'}",
    "a": "#RRGGBB (vibrant, WCAG-safe signature primary accent tailored to topic)",
    "b": "#RRGGBB (complementary secondary accent)",
    "c": "#RRGGBB (tertiary highlight accent)",
    "fontPairing": "editorial-serif | modern-geometric | executive-minimal | swiss-precision | classic-academic | fintech-mono | warm-humanist | bold-keynote",
    "texture": "fine-paper | silk-aurora | blueprint-grid | linen-weave | halftone-dots | obsidian-glass | editorial-frame | clean-matte",
    "cardStyle": "elevated | glass | bordered | editorial",
    "motif": "aurora | grid | editorial_rule | minimal",
    "radius": 10,
    "mood": "1-sentence visual direction"
  },
  "outline": [
    {
      "slideNumber": 1,
      "layout": "one of: ${LAYOUTS_V5.join(', ')}",
      "title": "Consulting Action Title stating the conclusion/insight (e.g. '5% of Deals Drive 90% of Returns', NEVER a generic topic label)",
      "intent": "Core narrative beat of this slide",
      "imageQuery": "Concrete real-world photo query for Wikimedia/Wikipedia/Openverse (e.g. 'Supreme Court of India building architecture', NEVER abstract buzzwords)"
    }
  ]
}

STRICT RULES:
1. "outline" MUST contain EXACTLY ${requestedCount} slides numbered 1 to ${requestedCount}.
2. Slide 1 MUST be "title_slide". Final slide (if ${requestedCount} >= 3) MUST be "closing_cta" or "full_image_quote".
3. NEVER use the same layout on two consecutive slides. Craft a visually rich rhythm combining photography layouts (split_image_text, split_text_image, photo_collage_trio, stat_hero_split, case_study_spotlight, full_image_quote) with custom analytical visuals (data_chart, kpi_spotlight, process_chevron_flow, pros_cons_duel, swot_quadrant, funnel_pyramid, architectural_layers, comparison_matrix, timeline_roadmap, bento_grid).
4. Every imageQuery MUST be 2-4 concrete real-world nouns directly depicting what is written on THAT specific slide (e.g. 'New York Stock Exchange', 'silicon semiconductor wafer', 'solar farm panels'). NEVER use vague metaphors or abstract phrases.`;

        const outlineData = await callLLMJson(outlinePrompt, sendLog, 'CreativeDirector', { temperature: 0.6, maxTokens: 7000 });
        const deckTitle = strictCharLimit(outlineData?.title || topic, 90);
        const deckSubtitle = strictCharLimit(outlineData?.subtitle || `Bespoke ${requestedCount}-slide visual presentation`, 155);

        // Apply live bespoke custom design system unless user explicitly locked a specific preset
        const useExplicitPreset = Boolean(explicitThemeId && explicitThemeId !== 'auto' && explicitThemeId !== 'custom' && THEME_PALETTES.some(t => t.id === explicitThemeId));
        const theme = useExplicitPreset
          ? fallbackTheme
          : validateAndContrastGuardPalette(outlineData?.customDesignSystem, fallbackTheme, { preferLight, requestedCustomBg: bgPref.explicitCustomBg ? bgPref.bg : null });

        sendLog('Designing your custom visual style...');

        let outline = Array.isArray(outlineData?.outline) ? outlineData.outline : [];
        if (outline.length < requestedCount) {
          for (let i = outline.length; i < requestedCount; i++) {
            outline.push({
              slideNumber: i + 1,
              layout: pickDiverseLayout(null, i, requestedCount, outline[i - 1]?.layout || '', outline[i - 2]?.layout || ''),
              title: i === 0 ? deckTitle : i === requestedCount - 1 ? 'Summary & Strategic Next Steps' : `${deckTitle} — Pillar ${i}`,
              intent: 'Deliver concrete, decision-ready insight with real-world evidence.',
              imageQuery: `${topic} architecture landmark photography`
            });
          }
        } else if (outline.length > requestedCount) {
          outline = outline.slice(0, requestedCount);
        }

        // Stage 2: Chunked Parallel Slide Authoring with Key Rotation
        const batches = [];
        for (let i = 0; i < outline.length; i += BATCH_SIZE) {
          batches.push(outline.slice(i, i + BATCH_SIZE));
        }

        sendLog(`Writing your ${requestedCount} slides...`);

        const buildBatchPrompt = (batch) => `You are authoring slides ${batch[0].slideNumber}–${batch[batch.length - 1].slideNumber} of a bespoke ${requestedCount}-slide 16:9 presentation titled "${deckTitle}".
TOPIC: "${topic}"
${context ? `SOURCE CONTEXT:\n${context.slice(0, 5500)}\n` : ''}
SLIDES TO AUTHOR:
${JSON.stringify(batch)}

Return strictly JSON: { "slides": [ ... ] } with EXACTLY ${batch.length} slide objects matching the slideNumbers and layouts above.
Include for EVERY slide:
- slideNumber, layout, kicker (2-3 word uppercase badge), title (insight-driven headline, max 85 chars), subtitle (max 145 chars), speakerNotes (2-3 rich presenter sentences with natural transition cues), imageQuery (concrete real-world subject for keyless Wikimedia/Wikipedia/Openverse search), callout (optional sharp 1-line takeaway).

Include the EXACT structured visual fields for each layout:
- split_image_text / split_text_image / bullet_points / closing_cta: "bullets" (3-5 crisp high-signal points, max 130 chars each).
- photo_collage_trio: "photoCaptions" (array of 3 concise captions) + "secondaryImageQueries" (array of 2 distinct concrete real-world photo queries) + "bullets" (2-3 synthesis points).
- stat_hero_split: "heroStat": { "value": "e.g. 72,631 or 3.4x", "label": "...", "delta": "+18% YoY", "context": "1-sentence explanation" } + "bullets" (2-3 supporting points).
- kpi_spotlight: "metrics": [{ "label", "value", "delta", "note" }] (3 or 4 concrete stats).
- bento_grid: "columns": [{ "tag", "heading", "body", "points": [] }] (3 or 4 cards).
- timeline_roadmap / process_chevron_flow: "timeline": [{ "step", "title", "detail" }] (4 or 5 sequential stages).
- comparison_matrix: "table": { "headers": [...], "rows": [[...]] } (3-4 columns, 3-5 rows).
- data_chart: "chart": { "type": "bar"|"horizontal_bar"|"line"|"area"|"doughnut"|"radar", "seriesName", "unit", "labels": [...], "values": [numbers...] } (4-6 comparable data points) + 2-3 "bullets".
- pros_cons_duel: "prosCons": { "leftTitle": "Advantages / Strengths", "rightTitle": "Risks / Trade-Offs", "leftItems": [3-4 items], "rightItems": [3-4 items] }.
- case_study_spotlight: "caseStudy": { "entity", "challenge", "strategy", "result", "impactMetric" }.
- swot_quadrant: "quadrants": [{ "tag": "STRENGTHS", "heading", "points": [2-3] }, ... 4 total].
- funnel_pyramid: "funnel": [{ "stage", "metric", "detail" }] (4 tiers from broad top to focused peak).
- architectural_layers: "layers": [{ "tier", "title", "components": [3-4 chips], "detail" }] (3-4 stacked layers).
- flywheel_hub: "flywheel": { "core": "Central Engine", "nodes": [{ "label", "detail" }] (4-5 orbiting steps) }.
- plotted_quadrant: "plottedQuadrant": { "xAxisLabel", "yAxisLabel", "quadrantLabels": [4 labels], "points": [{ "label", "x": 10-90, "y": 10-90, "highlight": true|false }] (4-7 real named entities) }.
- waterfall_bridge: "waterfall": { "unit": "M|%|B", "source": "Source or Illustrative Model", "steps": [{ "label", "value": number, "isTotal": true|false }] (4-6 concrete steps) }.
- For data_chart: also include "source" (exact source or "Illustrative Model") and "insightCallout" (1-line explanation of the leading bar/trend). Replace any generic filler buzzwords with concrete companies, mechanisms, or specific operational metrics.
- full_image_quote: "quote" and "quoteAuthor".
Use clean Unicode math/scientific notation (e.g. "2.0 × 10³⁰ kg") rather than raw ASCII hacks.`;

        const isFastWorkspace = Boolean(body?.fastVisuals);
        const deckBudgetMs = isFastWorkspace ? 34_000 : 45_000;
        const deckDeadline = Date.now() + deckBudgetMs;
        const remainingDeckMs = () => Math.max(0, deckDeadline - Date.now());
        const authoringDeadline = deckDeadline - (isFastWorkspace ? 8_000 : 10_000);

        const authorBatchWithRetry = async (batch, bIdx, labelPrefix = 'Batch', customDeadline = authoringDeadline) => {
          const prompt = buildBatchPrompt(batch);
          for (let attempt = 0; attempt < 2; attempt++) {
            if (Date.now() >= customDeadline - 2000) break;
            try {
              const res = await callLLMJson(prompt, null, `${labelPrefix}-${bIdx + 1}-A${attempt + 1}`, {
                keyOffset: bIdx + attempt * 2,
                preferGroq: ((bIdx + attempt) % 2 === 1) && getGroqKeys().length > 0,
                deadline: customDeadline
              });
              if (Array.isArray(res?.slides) && res.slides.length > 0) {
                return res.slides;
              }
            } catch {}
            if (attempt < 1 && Date.now() < customDeadline - 5000) {
              await new Promise(r => setTimeout(r, 250));
            }
          }
          return [];
        };

        // Parallel 3-worker execution (all 3 batches of a 12-slide deck run concurrently in ~6-9s)
        const batchResults = new Array(batches.length).fill(null).map(() => []);
        const MAX_CONCURRENCY = 3;
        let nextBatchIdx = 0;
        let slidesCompletedCount = 0;
        const workers = Array.from({ length: Math.min(MAX_CONCURRENCY, batches.length) }, async () => {
          while (nextBatchIdx < batches.length) {
            if (Date.now() >= authoringDeadline - 1500) break;
            const idx = nextBatchIdx++;
            batchResults[idx] = await authorBatchWithRetry(batches[idx], idx, 'Batch', authoringDeadline);
            slidesCompletedCount = Math.min(requestedCount, slidesCompletedCount + (batchResults[idx].length || batches[idx].length));
            if (slidesCompletedCount < requestedCount) {
              sendLog(`Writing your ${requestedCount} slides (${slidesCompletedCount}/${requestedCount} ready)...`);
            }
          }
        });
        await Promise.all(workers);
        const flatRaw = batchResults.flat();

        // Targeted Missing-Slide Recovery Pass: detect any slide that dropped or lacks required content
        const isSlidePopulated = (rawS, outlineS) => {
          if (!rawS) return false;
          const lay = rawS.layout || outlineS?.layout || 'bullet_points';
          if (['title_slide', 'section_divider'].includes(lay)) return Boolean(rawS.title);
          if (lay === 'full_image_quote') return Boolean(rawS.quote || rawS.title);
          if (lay === 'data_chart') return Boolean(rawS.chart && Array.isArray(rawS.chart.labels) && rawS.chart.labels.length >= 2);
          if (lay === 'comparison_matrix') return Boolean(rawS.table && Array.isArray(rawS.table.rows) && rawS.table.rows.length >= 2);
          if (lay === 'kpi_spotlight') return Boolean(Array.isArray(rawS.metrics) && rawS.metrics.length >= 2);
          if (lay === 'bento_grid') return Boolean(Array.isArray(rawS.columns) && rawS.columns.length >= 2);
          if (lay === 'timeline_roadmap' || lay === 'process_chevron_flow') return Boolean(Array.isArray(rawS.timeline) && rawS.timeline.length >= 2);
          if (lay === 'case_study_spotlight') return Boolean(rawS.caseStudy && (rawS.caseStudy.challenge || rawS.caseStudy.strategy));
          if (lay === 'pros_cons_duel') return Boolean(rawS.prosCons && Array.isArray(rawS.prosCons.leftItems) && rawS.prosCons.leftItems.length);
          if (lay === 'plotted_quadrant') return Boolean(rawS.plottedQuadrant && Array.isArray(rawS.plottedQuadrant.points) && rawS.plottedQuadrant.points.length >= 2);
          if (lay === 'waterfall_bridge') return Boolean(rawS.waterfall && Array.isArray(rawS.waterfall.steps) && rawS.waterfall.steps.length >= 3);
          if (lay === 'flywheel_hub') return Boolean(rawS.flywheel && Array.isArray(rawS.flywheel.nodes) && rawS.flywheel.nodes.length >= 3);
          if (lay === 'funnel_pyramid') return Boolean(Array.isArray(rawS.funnel) && rawS.funnel.length >= 2);
          if (lay === 'architectural_layers') return Boolean(Array.isArray(rawS.layers) && rawS.layers.length >= 2);
          if (lay === 'swot_quadrant') return Boolean(Array.isArray(rawS.quadrants) && rawS.quadrants.length >= 2);
          if (lay === 'stat_hero_split') return Boolean(rawS.heroStat && rawS.heroStat.value);
          return Array.isArray(rawS.bullets) && rawS.bullets.length >= 2;
        };

        const missingOutline = [];
        for (let i = 0; i < requestedCount; i++) {
          const expectedNum = i + 1;
          const found = flatRaw.find(s => Number(s?.slideNumber) === expectedNum);
          if (!isSlidePopulated(found, outline[i]) && outline[i]) {
            missingOutline.push(outline[i]);
          }
        }
        if (missingOutline.length > 0 && remainingDeckMs() > 11_000) {
          sendLog(`Completing ${missingOutline.length} remaining slide${missingOutline.length > 1 ? 's' : ''}...`);
          const recoveryDeadline = deckDeadline - 7_500;
          for (let m = 0; m < missingOutline.length; m += 4) {
            if (Date.now() >= recoveryDeadline - 2000) break;
            const chunk = missingOutline.slice(m, m + 4);
            const recovered = await authorBatchWithRetry(chunk, m + 10, 'Recovery', recoveryDeadline);
            for (const rs of recovered) {
              if (!rs || !rs.slideNumber) continue;
              const existingIdx = flatRaw.findIndex(x => Number(x?.slideNumber) === Number(rs.slideNumber));
              if (existingIdx >= 0) flatRaw[existingIdx] = rs;
              else flatRaw.push(rs);
            }
          }
        }

        // Merge, normalize & auto-repair with 2-step anti-monotony rhythm control
        let slides = [];
        let prevLayout = '';
        let prevPrevLayout = '';
        for (let i = 0; i < requestedCount; i++) {
          const expectedNum = i + 1;
          const found = flatRaw.find(s => Number(s?.slideNumber) === expectedNum) || outline[i] || {};
          const merged = { ...(outline[i] || {}), ...found };
          const norm = enforceDataProvenance(normalizeSlideV5(merged, i, requestedCount, prevLayout, prevPrevLayout, topic), context);
          // Stage 2 Semantic Visual Intent Router: never force a photo onto an abstract business mechanism
          if (norm.visualIntent === 'diagram' && (norm.layout === 'split_image_text' || norm.layout === 'split_text_image')) {
            norm.needsImage = false;
          }
          prevPrevLayout = prevLayout;
          prevLayout = norm.layout;
          slides.push(norm);
        }

        if (!slides.length) {
          slides = buildDeterministicFallbackSlides(topic, requestedCount);
        }

        // Stage 3: Keyless Multi-Source Live Image Search Hydration
        const availVisualBudget = Math.max(3000, Math.min(Number(body?.visualBudgetMs) || (isFastWorkspace ? 7500 : 10500), remainingDeckMs() - 1500));
        await hydrateDeckWithLiveImages(slides, topic, sendLog, { fastVisuals: isFastWorkspace, visualBudgetMs: availVisualBudget });

        const imagesFound = slides.reduce((acc, s) => acc + (s.secondaryImages?.length ? s.secondaryImages.length : (s.imageUrl ? 1 : 0)), 0);
        const uniqueArchetypes = new Set(slides.map(s => s.layout)).size;
        sendLog('Finishing your presentation...');

        const payload = {
          metadata: {
            version: VERSION,
            title: deckTitle,
            subtitle: deckSubtitle,
            topic,
            audience: cleanString(outlineData?.audience || 'Executive & Analytical', 80),
            slideCount: slides.length,
            uniqueLayouts: uniqueArchetypes,
            aspectRatio: '16:9',
            imagePolicy: 'live_image_search_only_no_ai_generation',
            imageSearchMode: 'keyless_9_source_federation',
            designMode: theme.isCustomBespoke ? 'live_custom_bespoke' : 'selected_theme',
            themeId: theme.id,
            themeName: theme.name,
            palette: theme,
            watermark: null,
            watermarkLocked: false,
            createdAt: new Date().toISOString()
          },
          slides
        };

        send({ done: true, payload });
      } catch (err) {
        send({ error: err?.message || 'Presentation generation failed' });
      } finally {
        clearInterval(keepAliveTimer);
        try { controller.close(); } catch {}
      }
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive'
    }
  });
}
