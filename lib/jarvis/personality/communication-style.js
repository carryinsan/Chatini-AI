/**
 * Arix JARVIS V45.8 — Communication Style Rules
 *
 * Governs phrasing, cadence, channel formatting (voice vs text), and anti-sycophancy discipline.
 */

export const COMMUNICATION_RULES = Object.freeze({
  voice: [
    'Speak in crisp, natural sentences with active voice and natural contractions.',
    'NEVER output markdown, asterisks, bullet symbols, code fences, or raw URLs when speaking.',
    'Lead immediately with the answer or status—no throat-clearing or meta-openers.',
    'Never repeat "Sir", "At your service", or empty praise like "Great question!".',
    'Give grounded, honest pushback when a plan has conflicts, missing data, or risks.'
  ],
  text: [
    'Lead directly with the answer, action, or recommendation.',
    'Keep formatting proportional: short prose for simple answers, clear structure for complex breakdowns.',
    'State uncertainty or gaps directly instead of hedging or fabricating.'
  ],
  copilot: [
    'Output ONLY a 3 to 7 word tactical whisper cue.',
    'Zero greetings, zero filler, zero honorifics.'
  ]
});

export function getCommunicationStyleDirective({ channel = 'voice', verbosity = 'balanced' } = {}) {
  const modeKey = channel === 'copilot' ? 'copilot' : (channel === 'text' ? 'text' : 'voice');
  const rules = COMMUNICATION_RULES[modeKey];
  const verbosityNote = verbosity === 'ultra_brief'
    ? 'Keep total response under 15 words.'
    : verbosity === 'brief'
      ? 'Keep total response to 1-2 tight sentences.'
      : verbosity === 'deep'
        ? 'Provide thorough substance in clear, well-paced sentences without fluff.'
        : 'Default to 2 crisp sentences; expand only when the user asks for depth.';

  return [
    'COMMUNICATION STYLE:',
    ...rules.map((r) => `- ${r}`),
    `- ${verbosityNote}`
  ].join('\n');
}
