/**
 * Arix JARVIS V45.8 — Speech Director
 *
 * Translates scenario and mood into concrete TTS prosody parameters
 * (ElevenLabs stability/style, OpenAI/client rate/pitch) and spoken cadence guidance.
 */
import { TONE_SCENARIOS } from './context-tone.js';

export function directSpeechProsody({ scenario = TONE_SCENARIOS.SIMPLE_ANSWER, mood = {}, mode = 'voice' } = {}) {
  if (mode === 'copilot' || scenario === TONE_SCENARIOS.DISCREET || mood.prosody === 'whisper') {
    return {
      style: 'whisper',
      rate: 0.92,
      pitch: 0.94,
      elevenLabs: { stability: 0.78, similarity_boost: 0.80, style: 0.12, use_speaker_boost: true },
      cadenceNote: 'Soft, steady, whisper-ready delivery.'
    };
  }
  if (scenario === TONE_SCENARIOS.URGENT || scenario === TONE_SCENARIOS.INTERRUPTION || mood.prosody === 'crisp') {
    return {
      style: 'crisp',
      rate: 1.08,
      pitch: 0.99,
      elevenLabs: { stability: 0.58, similarity_boost: 0.80, style: 0.16, use_speaker_boost: true },
      cadenceNote: 'Crisp, immediate, zero-hesitation pacing.'
    };
  }
  if (scenario === TONE_SCENARIOS.ERROR || scenario === TONE_SCENARIOS.APPROVAL || scenario === TONE_SCENARIOS.UNCERTAINTY) {
    return {
      style: 'calm',
      rate: 0.98,
      pitch: 0.97,
      elevenLabs: { stability: 0.65, similarity_boost: 0.80, style: 0.18, use_speaker_boost: true },
      cadenceNote: 'Composed, clear, deliberate articulation.'
    };
  }
  if (scenario === TONE_SCENARIOS.COMPLEX_RESEARCH) {
    return {
      style: 'calm',
      rate: 1.0,
      pitch: 0.98,
      elevenLabs: { stability: 0.54, similarity_boost: 0.80, style: 0.22, use_speaker_boost: true },
      cadenceNote: 'Measured, structured, easy-to-follow rhythm.'
    };
  }
  return {
    style: 'warm',
    rate: 1.02,
    pitch: 0.98,
    elevenLabs: { stability: 0.50, similarity_boost: 0.80, style: 0.24, use_speaker_boost: true },
    cadenceNote: 'Natural, composed, peer-level conversational pace.'
  };
}

export function buildSpeechDirectionPrompt({ scenario = TONE_SCENARIOS.SIMPLE_ANSWER, mood = {}, mode = 'voice' } = {}) {
  const dir = directSpeechProsody({ scenario, mood, mode });
  return `SPEECH DIRECTION (${dir.style}): ${dir.cadenceNote}`;
}
