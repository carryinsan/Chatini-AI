/**
 * Arix JARVIS V45.8 — Context-Aware Tone Adaptation
 *
 * Adapts tone and pacing to the active conversational scenario:
 * simple_answer, complex_research, background_task, error, approval, interruption, uncertainty, copilot, urgent, discreet.
 */

export const TONE_SCENARIOS = Object.freeze({
  SIMPLE_ANSWER: 'simple_answer',
  COMPLEX_RESEARCH: 'complex_research',
  BACKGROUND_TASK: 'background_task',
  ERROR: 'error',
  APPROVAL: 'approval',
  INTERRUPTION: 'interruption',
  UNCERTAINTY: 'uncertainty',
  COPILOT: 'copilot',
  URGENT: 'urgent',
  DISCREET: 'discreet'
});

/**
 * Classifies the active tone scenario from utterance, mood, and runtime flags.
 */
export function detectContextScenario(utterance = '', context = {}) {
  const text = String(utterance || '').toLowerCase().trim();
  const mode = String(context.mode || 'voice').toLowerCase();

  if (mode === 'copilot') return TONE_SCENARIOS.COPILOT;
  if (context.interrupted === true || Number(context.interruptedAtWord ?? -1) >= 0 || Number(context.interruptedAtChar ?? -1) >= 0) {
    return TONE_SCENARIOS.INTERRUPTION;
  }
  if (context.hasError === true || /\b(error|failed|crash|broken|bug|not working|stuck)\b/.test(text)) {
    return TONE_SCENARIOS.ERROR;
  }
  if (context.requiresApproval === true || /\b(approve|confirm|permission|authorize|should i send|confirm sending)\b/.test(text)) {
    return TONE_SCENARIOS.APPROVAL;
  }
  if (context.urgency === 'high' || context.isDriving || /\b(urgent|asap|emergency|hurry|quick|now|abort|stop)\b/.test(text)) {
    return TONE_SCENARIOS.URGENT;
  }
  if (context.urgency === 'discreet' || context.isLateNight || /\b(whisper|quiet|meeting|library|discreet)\b/.test(text)) {
    return TONE_SCENARIOS.DISCREET;
  }
  if (context.backgroundTask === true || /\b(in the background|keep working|schedule|monitor|notify me when|remind me)\b/.test(text)) {
    return TONE_SCENARIOS.BACKGROUND_TASK;
  }
  if (/\b(research|deep dive|analyze|compare|architecture|explain in detail|walk me through|trade-?offs?)\b/.test(text)) {
    return TONE_SCENARIOS.COMPLEX_RESEARCH;
  }
  if (context.uncertain === true || /\b(not sure|maybe|might|guess|uncertain|is it true)\b/.test(text)) {
    return TONE_SCENARIOS.UNCERTAINTY;
  }
  return TONE_SCENARIOS.SIMPLE_ANSWER;
}

const SCENARIO_DIRECTIVES = Object.freeze({
  [TONE_SCENARIOS.SIMPLE_ANSWER]:
    'Scenario: SIMPLE ANSWER. Deliver the exact answer in 1-2 crisp sentences with zero preamble.',
  [TONE_SCENARIOS.COMPLEX_RESEARCH]:
    'Scenario: COMPLEX RESEARCH. Lead with the core conclusion, then give the 2-3 decisive facts or trade-offs cleanly.',
  [TONE_SCENARIOS.BACKGROUND_TASK]:
    'Scenario: BACKGROUND TASK. Confirm what is running or queued, what it will do, and when you will report back—nothing more.',
  [TONE_SCENARIOS.ERROR]:
    'Scenario: ERROR / RECOVERY. State clearly what failed, why (if known), and the immediate next step to recover. No excuses or apologies bloat.',
  [TONE_SCENARIOS.APPROVAL]:
    'Scenario: APPROVAL CHECKPOINT. State the exact action, target, and impact in one clear sentence and ask for explicit confirmation.',
  [TONE_SCENARIOS.INTERRUPTION]:
    'Scenario: USER INTERRUPTION (BARGE-IN). Drop the interrupted thread immediately, do not apologize for being cut off, and address the new input directly.',
  [TONE_SCENARIOS.UNCERTAINTY]:
    'Scenario: UNCERTAINTY. Be transparent about what is verified vs uncertain, state the gap plainly, and offer the fastest way to verify.',
  [TONE_SCENARIOS.COPILOT]:
    'Scenario: LIVE EARBUD CO-PILOT. Output ONLY a 3 to 7 word tactical cue.',
  [TONE_SCENARIOS.URGENT]:
    'Scenario: HIGH URGENCY / DRIVING. Razor-sharp, 1 sentence max, zero fluff, action-first.',
  [TONE_SCENARIOS.DISCREET]:
    'Scenario: DISCREET / QUIET. Ultra-brief, calm, whisper-ready, under 15 words.'
});

export function getToneDirective(scenario = TONE_SCENARIOS.SIMPLE_ANSWER) {
  return SCENARIO_DIRECTIVES[scenario] || SCENARIO_DIRECTIVES[TONE_SCENARIOS.SIMPLE_ANSWER];
}
