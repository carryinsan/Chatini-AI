/**
 * Arix JARVIS V45.8 — Response Controller
 *
 * Enforces sentence/token budgets per scenario and removes repetitive butler/sycophantic
 * phrasing ("At your service", "Great question!", overused "Sir") from spoken outputs.
 */
import { TONE_SCENARIOS } from './context-tone.js';

export function computeResponseBudget({ scenario = TONE_SCENARIOS.SIMPLE_ANSWER, mood = {}, mode = 'voice' } = {}) {
  if (mode === 'copilot' || scenario === TONE_SCENARIOS.COPILOT) {
    return { maxSentences: 1, maxTokens: 40, verbosity: 'ultra_brief' };
  }
  if (scenario === TONE_SCENARIOS.URGENT || scenario === TONE_SCENARIOS.DISCREET) {
    return { maxSentences: 1, maxTokens: 120, verbosity: 'ultra_brief' };
  }
  if (scenario === TONE_SCENARIOS.INTERRUPTION || scenario === TONE_SCENARIOS.APPROVAL || scenario === TONE_SCENARIOS.BACKGROUND_TASK) {
    return { maxSentences: 2, maxTokens: 180, verbosity: 'brief' };
  }
  if (scenario === TONE_SCENARIOS.COMPLEX_RESEARCH) {
    return { maxSentences: Math.max(4, Number(mood.maxSpokenSentences || 4)), maxTokens: 420, verbosity: 'deep' };
  }
  if (scenario === TONE_SCENARIOS.ERROR || scenario === TONE_SCENARIOS.UNCERTAINTY) {
    return { maxSentences: 2, maxTokens: 220, verbosity: 'brief' };
  }
  return {
    maxSentences: Number(mood.maxSpokenSentences || 2),
    maxTokens: 320,
    verbosity: 'balanced'
  };
}

/**
 * Post-processes an assistant response to strip robotic/caricature clichés and enforce sentence caps.
 */
export function polishPersonalityResponse(rawText, { maxSentences = 0, stripCliches = true } = {}) {
  let text = String(rawText || '').trim();
  if (!text) return '';

  if (stripCliches) {
    // Strip leading sycophantic/butler filler without harming real content
    text = text.replace(
      /^(?:(?:certainly|absolutely|of course|right away|yes|sure thing|great question|that's a great question)(?:,\s*sir)?[!.,\s]+|(?:at your service(?:,\s*sir)?[!.,\s]+))+/i,
      ''
    );
    // Remove trailing ", Sir." / "at your service." clichés
    text = text.replace(/(?:,\s*sir|\s+at your service)([.!?])\s*$/i, '$1');
    text = text.trim();
  }

  if (maxSentences > 0) {
    const parts = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
    text = parts.slice(0, maxSentences).join(' ').trim();
  }

  return text;
}
