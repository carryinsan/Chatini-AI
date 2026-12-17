/**
 * Arix JARVIS V45.8 — Interaction Memory
 *
 * Tracks lightweight per-user conversational rhythm & style preferences in Redis
 * (preferred brevity, interruption frequency, recent scenarios, preferred name)
 * so JARVIS adapts naturally over time without becoming repetitive.
 */
import { kvGetJson, kvSetJson } from '../state-store.js';

function safeUserId(userId = 'owner') {
  return String(userId || 'owner').replace(/[^a-zA-Z0-9._:@-]/g, '_').slice(0, 64) || 'owner';
}

function defaultProfile(uid) {
  return {
    userId: uid,
    preferredBrevity: 'balanced',
    interruptionCount: 0,
    totalTurns: 0,
    recentScenarios: [],
    preferredAddress: '',
    updatedAt: null
  };
}

export async function getInteractionStyleProfile(userId = 'owner') {
  const uid = safeUserId(userId);
  const stored = await kvGetJson(`persona_imem:${uid}`, null);
  if (stored && typeof stored === 'object') {
    return { ...defaultProfile(uid), ...stored };
  }
  return defaultProfile(uid);
}

export async function recordInteractionSignal(
  userId = 'owner',
  { scenario = '', interrupted = false, brevityHint = '', preferredAddress = '' } = {}
) {
  const uid = safeUserId(userId);
  const profile = await getInteractionStyleProfile(uid);
  profile.totalTurns = Number(profile.totalTurns || 0) + 1;
  if (interrupted) {
    profile.interruptionCount = Number(profile.interruptionCount || 0) + 1;
    // Frequent interruptions suggest the user prefers tighter, punchier replies
    if (profile.interruptionCount >= 3 && profile.preferredBrevity === 'balanced') {
      profile.preferredBrevity = 'brief';
    }
  }
  if (brevityHint && ['ultra_brief', 'brief', 'balanced', 'deep'].includes(brevityHint)) {
    profile.preferredBrevity = brevityHint;
  }
  if (preferredAddress && String(preferredAddress).trim().toLowerCase() !== 'sir') {
    profile.preferredAddress = String(preferredAddress).trim().slice(0, 48);
  }
  if (scenario) {
    const next = Array.isArray(profile.recentScenarios) ? profile.recentScenarios.slice(-7) : [];
    next.push(String(scenario).slice(0, 32));
    profile.recentScenarios = next;
  }
  profile.updatedAt = new Date().toISOString();
  await kvSetJson(`persona_imem:${uid}`, profile, 86400 * 60);
  return profile;
}

export function buildInteractionMemoryCue(profile) {
  if (!profile || typeof profile !== 'object') return '';
  const cues = [];
  if (profile.preferredBrevity && profile.preferredBrevity !== 'balanced') {
    cues.push(`User tends to prefer ${profile.preferredBrevity.replace('_', ' ')} replies.`);
  }
  if (Number(profile.interruptionCount || 0) >= 2) {
    cues.push('User frequently interrupts long answers; keep openings extra tight.');
  }
  if (profile.preferredAddress) {
    cues.push(`Preferred address: ${profile.preferredAddress} (use sparingly).`);
  }
  return cues.length ? `INTERACTION MEMORY:\n- ${cues.join('\n- ')}` : '';
}
