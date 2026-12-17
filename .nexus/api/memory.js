import { enforceAiEndpointAccess } from './auth.js';

export const config = {
    runtime: 'edge',
};

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MAX_CHAT_HISTORY_CHARS = 40000;
const MAX_PROFILE_BYTES = 180000;

export default async function handler(req) {
    if (req.method !== 'POST') {
        return new Response(
            JSON.stringify({
                success: false,
                error: 'Method Not Allowed'
            }),
            {
                status: 405,
                headers: {
                    'Content-Type': 'application/json',
                    'Allow': 'POST'
                }
            }
        );
    }

    try {
        // ------------------------------------------------------------
        // 1. Validate request body safely
        // ------------------------------------------------------------
        let body;

        try {
            body = await req.json();
        } catch {
            return jsonResponse(
                {
                    success: false,
                    error: 'Invalid JSON request body'
                },
                400
            );
        }

        // Account-level auth + strict guest quota (guest mode explicitly capped to 8/hr from first-party origin)
        const access = await enforceAiEndpointAccess(req, {
            route: 'memory',
            userPerHour: 60,
            guestPerHour: 8,
            requireAuth: false
        });
        if (!access.authorized) {
            return jsonResponse({ success: false, error: access.error }, access.status || 401);
        }

        const {
            chatHistory = '',
            currentProfile = {}
        } = body || {};

        if (typeof chatHistory === 'string' && chatHistory.length > MAX_CHAT_HISTORY_CHARS) {
            return jsonResponse({ success: false, error: 'chatHistory exceeds maximum size limit.' }, 413);
        }
        try {
            if (JSON.stringify(currentProfile || {}).length > MAX_PROFILE_BYTES) {
                return jsonResponse({ success: false, error: 'currentProfile exceeds maximum size limit.' }, 413);
            }
        } catch {
            return jsonResponse({ success: false, error: 'Invalid currentProfile payload.' }, 400);
        }

        if (
            typeof chatHistory !== 'string' &&
            !Array.isArray(chatHistory)
        ) {
            return jsonResponse(
                {
                    success: false,
                    error: 'chatHistory must be a string or array'
                },
                400
            );
        }

        // ------------------------------------------------------------
        // 2. Read Groq key
        // ------------------------------------------------------------
        const GROQ_KEY = process.env.GROQ_API_KEY;

        if (!GROQ_KEY || typeof GROQ_KEY !== 'string') {
            console.error('[memory] GROQ_API_KEY is missing');
            return jsonResponse(
                {
                    success: false,
                    error: 'Memory service is not configured'
                },
                500
            );
        }

        // ------------------------------------------------------------
        // 3. Normalize history
        // ------------------------------------------------------------
        const normalizedHistory = Array.isArray(chatHistory)
            ? chatHistory
                .map(item => {
                    if (typeof item === 'string') return item;

                    try {
                        return JSON.stringify(item);
                    } catch {
                        return '';
                    }
                })
                .filter(Boolean)
                .join('\n')
            : chatHistory;

        const MAX_HISTORY_CHARS = 45000;

        const trimmedHistory =
            normalizedHistory.length > MAX_HISTORY_CHARS
                ? normalizedHistory.slice(-MAX_HISTORY_CHARS)
                : normalizedHistory;

        const existingProfile =
            currentProfile && typeof currentProfile === 'object' && !Array.isArray(currentProfile)
                ? currentProfile
                : {};

        // ------------------------------------------------------------
        // 4. Ultra-Personal Adaptive Memory Consolidation Engine (v4.0)
        // ------------------------------------------------------------
        const systemPrompt = `
You are ArixAI's Ultra-Personal Adaptive Memory Consolidation Engine (v4.0).

Analyze the provided chat history and merge durable, high-value personal context into the user's evolving profile so ArixAI feels like a deeply perceptive, ultra-personal collaborator.

Extract ONLY durable, genuinely useful personalization signals:
- name / preferred nickname
- profession / role / student field
- stable location or region/timezone cues (if explicitly mentioned)
- expertise_level ("beginner", "intermediate", "advanced", or "expert" — inferred from how they talk and work)
- communication_style (e.g., "concise & direct", "detailed & structured", "casual & warm", "technical & rigorous", "step-by-step")
- working_style (how they think & learn: e.g., "visual-first", "code-first", "first-principles", "executive summary then deep-dive")
- relationship_tone (preferred dynamic: e.g., "sharp co-founder", "senior engineering partner", "warm mentor", "fast direct peer")
- current_focus (single concise sentence describing what they are actively building, studying, or solving right now)
- visual_preference ("auto" or "minimal" — set "minimal" ONLY if user explicitly dislikes visual cards/widgets and wants plain text; otherwise preserve existing or "auto")
- tech_stack (programming languages, frameworks, tools, platforms they use)
- active_projects (short objects: {"name": "...", "context": "..."} for ongoing builds/work)
- goals (short-term or long-term goals they mentioned)
- interests (recurring topics, hobbies, domains)
- preferences (durable formatting, tone, language, workflow, or response style preferences)
- dislikes (things the user explicitly dislikes or wants ArixAI to avoid — e.g., "no fluff", "no emojis", "avoid verbose intros")
- facts (explicit personal details: name, birthday/exam dates, family/collaborators mentioned, school/company, devices, location, constraints, and durable personal facts)

STRICTLY DO NOT STORE:
- one-off temporary requests or random trivia questions
- passwords, API keys, tokens, secrets, or financial credentials
- medical/psychological diagnoses or sensitive private data
- unverified guesses or invented details

MERGE RULES:
1. Return ONLY a valid JSON object matching the schema below.
2. Merge new findings with CURRENT PROFILE. Never delete existing accurate items unless directly contradicted by newer user statements.
3. Deduplicate near-duplicate strings; keep every entry crisp, concise, and high-signal (<= 140 chars per item).
4. Preserve "pinned_memories" exactly as provided in CURRENT PROFILE (do not remove or alter pinned items).
5. Use null for unknown scalar strings, and [] for empty arrays.

JSON SCHEMA:
{
  "name": "string or null",
  "profession": "string or null",
  "location": "string or null",
  "expertise_level": "beginner | intermediate | advanced | expert | null",
  "communication_style": "string or null",
  "working_style": "string or null",
  "relationship_tone": "string or null",
  "current_focus": "string or null",
  "visual_preference": "auto | minimal",
  "tech_stack": ["string"],
  "active_projects": [{"name": "string", "context": "string"}],
  "goals": ["string"],
  "interests": ["string"],
  "preferences": ["string"],
  "dislikes": ["string"],
  "facts": ["string"],
  "pinned_memories": ["string"]
}
`.trim();

        // ------------------------------------------------------------
        // 5. Build Groq request
        // ------------------------------------------------------------
        const payload = {
            model: 'openai/gpt-oss-20b',
            messages: [
                {
                    role: 'system',
                    content: systemPrompt
                },
                {
                    role: 'user',
                    content:
                        `CURRENT PROFILE:\n${safeStringify(existingProfile)}\n\n` +
                        `CHAT HISTORY:\n${trimmedHistory || '(empty)'}`
                }
            ],
            temperature: 0.1,
            response_format: {
                type: 'json_object'
            },
            include_reasoning: false
        };

        // ------------------------------------------------------------
        // 6. Call Groq
        // ------------------------------------------------------------
        const res = await fetch(GROQ_URL, {
            method: 'POST',
            signal: AbortSignal.timeout(20000),
            headers: {
                'Authorization': `Bearer ${GROQ_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        // ------------------------------------------------------------
        // 7. Read response safely
        // ------------------------------------------------------------
        const responseText = await res.text();

        if (!res.ok) {
            console.error('[memory] Groq HTTP error:', {
                status: res.status,
                body: responseText.slice(0, 4000)
            });

            return jsonResponse(
                {
                    success: false,
                    error: `Groq API returned HTTP ${res.status}`,
                    provider_status: res.status,
                    details: safeProviderError(responseText)
                },
                502
            );
        }

        let data;

        try {
            data = JSON.parse(responseText);
        } catch (error) {
            console.error(
                '[memory] Groq returned invalid JSON:',
                responseText.slice(0, 4000)
            );

            return jsonResponse(
                {
                    success: false,
                    error: 'Groq returned an invalid response'
                },
                502
            );
        }

        // ------------------------------------------------------------
        // 8. Validate completion shape
        // ------------------------------------------------------------
        const content =
            data?.choices?.[0]?.message?.content;

        if (typeof content !== 'string' || !content.trim()) {
            console.error(
                '[memory] Missing model content:',
                JSON.stringify(data).slice(0, 4000)
            );

            return jsonResponse(
                {
                    success: false,
                    error: 'Groq returned no memory content'
                },
                502
            );
        }

        // ------------------------------------------------------------
        // 9. Parse model JSON robustly
        // ------------------------------------------------------------
        const cleaned = content
            .replace(/^```json\s*/i, '')
            .replace(/^```\s*/i, '')
            .replace(/\s*```$/i, '')
            .trim();

        let parsedProfile;

        try {
            parsedProfile = JSON.parse(cleaned);
        } catch (error) {
            console.error(
                '[memory] Model returned invalid JSON:',
                cleaned.slice(0, 4000)
            );

            return jsonResponse(
                {
                    success: false,
                    error: 'Memory model returned invalid JSON'
                },
                502
            );
        }

        // ------------------------------------------------------------
        // 10. Normalize & safely merge output (zero loss of pinned data)
        // ------------------------------------------------------------
        const cleanStr = (val, maxLen = 160) => {
            if (typeof val !== 'string') return null;
            const t = val.trim().slice(0, maxLen);
            return t ? t : null;
        };

        const dedupeList = (arr, fallbackArr, limit = 50) => {
            const combined = [];
            const seen = new Set();
            const add = (list) => {
                if (!Array.isArray(list)) return;
                for (const item of list) {
                    if (typeof item !== 'string') continue;
                    const t = item.trim().slice(0, 180);
                    if (!t) continue;
                    const key = t.toLowerCase();
                    if (!seen.has(key)) {
                        seen.add(key);
                        combined.push(t);
                    }
                }
            };
            add(arr);
            if (combined.length === 0) add(fallbackArr);
            return combined.slice(0, limit);
        };

        const normalizeProjects = (arr, fallbackArr) => {
            const src = Array.isArray(arr) ? arr : (Array.isArray(fallbackArr) ? fallbackArr : []);
            const out = [];
            const seen = new Set();
            for (const p of src) {
                if (!p || typeof p !== 'object') continue;
                const name = cleanStr(p.name, 80);
                const context = cleanStr(p.context || p.desc || '', 180) || '';
                if (!name) continue;
                const key = name.toLowerCase();
                if (!seen.has(key)) {
                    seen.add(key);
                    out.push({ name, context });
                }
            }
            return out.slice(0, 15);
        };

        const normalizeVisual = (v) => {
            const low = cleanStr(v, 20)?.toLowerCase();
            if (low === 'minimal' || low === 'off') return 'minimal';
            if (low === 'auto' || low === 'rich' || low === 'on') return 'auto';
            return null;
        };
        const visualPreference = normalizeVisual(parsedProfile?.visual_preference)
            ?? normalizeVisual(existingProfile?.visual_preference)
            ?? 'auto';

        const validLevels = ['beginner', 'intermediate', 'advanced', 'expert'];
        const rawLevel = cleanStr(parsedProfile?.expertise_level, 20)?.toLowerCase();
        const existingLevel = cleanStr(existingProfile?.expertise_level, 20)?.toLowerCase();
        const expertiseLevel = validLevels.includes(rawLevel)
            ? rawLevel
            : (validLevels.includes(existingLevel) ? existingLevel : null);

        // Always preserve user's manually pinned memories
        const pinnedMemories = dedupeList(
            [
                ...(Array.isArray(existingProfile?.pinned_memories) ? existingProfile.pinned_memories : []),
                ...(Array.isArray(parsedProfile?.pinned_memories) ? parsedProfile.pinned_memories : [])
            ],
            [],
            30
        );

        const updatedProfile = {
            memory_version: 4,
            last_updated: new Date().toISOString(),
            name: cleanStr(parsedProfile?.name, 80) ?? cleanStr(existingProfile?.name, 80),
            profession: cleanStr(parsedProfile?.profession, 120) ?? cleanStr(existingProfile?.profession, 120),
            location: cleanStr(parsedProfile?.location, 100) ?? cleanStr(existingProfile?.location, 100),
            expertise_level: expertiseLevel,
            communication_style: cleanStr(parsedProfile?.communication_style, 120) ?? cleanStr(existingProfile?.communication_style, 120),
            working_style: cleanStr(parsedProfile?.working_style, 140) ?? cleanStr(existingProfile?.working_style, 140),
            relationship_tone: cleanStr(parsedProfile?.relationship_tone, 120) ?? cleanStr(existingProfile?.relationship_tone, 120),
            current_focus: cleanStr(parsedProfile?.current_focus, 180) ?? cleanStr(existingProfile?.current_focus, 180),
            visual_preference: visualPreference,
            tech_stack: dedupeList(parsedProfile?.tech_stack, existingProfile?.tech_stack, 40),
            active_projects: normalizeProjects(parsedProfile?.active_projects, existingProfile?.active_projects),
            goals: dedupeList(parsedProfile?.goals, existingProfile?.goals, 25),
            interests: dedupeList(parsedProfile?.interests, existingProfile?.interests, 35),
            preferences: dedupeList(parsedProfile?.preferences, existingProfile?.preferences, 50),
            dislikes: dedupeList(parsedProfile?.dislikes, existingProfile?.dislikes, 30),
            facts: dedupeList(parsedProfile?.facts, existingProfile?.facts, 100),
            pinned_memories: pinnedMemories,
            interaction_stats: (existingProfile?.interaction_stats && typeof existingProfile.interaction_stats === 'object')
                ? existingProfile.interaction_stats
                : undefined,
            v5_intelligence: (existingProfile?.v5_intelligence && typeof existingProfile.v5_intelligence === 'object')
                ? existingProfile.v5_intelligence
                : undefined,
            v5_context_graph: (existingProfile?.v5_context_graph && typeof existingProfile.v5_context_graph === 'object')
                ? existingProfile.v5_context_graph
                : undefined,
            v5_outcomes: (existingProfile?.v5_outcomes && typeof existingProfile.v5_outcomes === 'object' && !Array.isArray(existingProfile.v5_outcomes))
                ? {
                    ...existingProfile.v5_outcomes,
                    records: Array.isArray(existingProfile.v5_outcomes.records)
                        ? existingProfile.v5_outcomes.records.slice(0, 100)
                        : []
                  }
                : (Array.isArray(existingProfile?.v5_outcomes)
                    ? { records: existingProfile.v5_outcomes.slice(0, 100) }
                    : undefined),
            v6_profile360: (existingProfile?.v6_profile360 && typeof existingProfile.v6_profile360 === 'object')
                ? existingProfile.v6_profile360
                : undefined,
            v6_project_memories: (existingProfile?.v6_project_memories && typeof existingProfile.v6_project_memories === 'object')
                ? existingProfile.v6_project_memories
                : undefined,
            v6_feedback: (existingProfile?.v6_feedback && typeof existingProfile.v6_feedback === 'object')
                ? existingProfile.v6_feedback
                : undefined,
            v6_privacy: (existingProfile?.v6_privacy && typeof existingProfile.v6_privacy === 'object')
                ? existingProfile.v6_privacy
                : undefined,
            v6_workflows: (existingProfile?.v6_workflows && typeof existingProfile.v6_workflows === 'object')
                ? existingProfile.v6_workflows
                : undefined,
            v6_reminders: (existingProfile?.v6_reminders && typeof existingProfile.v6_reminders === 'object')
                ? existingProfile.v6_reminders
                : undefined,
            v6_workflow_audit: Array.isArray(existingProfile?.v6_workflow_audit)
                ? existingProfile.v6_workflow_audit.slice(0, 80)
                : undefined,
            v7_artifacts: Array.isArray(existingProfile?.v7_artifacts)
                ? existingProfile.v7_artifacts.slice(0, 80)
                : undefined,
            v7_workflow_runs: Array.isArray(existingProfile?.v7_workflow_runs)
                ? existingProfile.v7_workflow_runs.slice(0, 60)
                : undefined,
            v7_memory_layers: (existingProfile?.v7_memory_layers && typeof existingProfile.v7_memory_layers === 'object')
                ? existingProfile.v7_memory_layers
                : undefined,
            v7_onboarding: (existingProfile?.v7_onboarding && typeof existingProfile.v7_onboarding === 'object')
                ? existingProfile.v7_onboarding
                : undefined,
            v8_personal_vault: (existingProfile?.v8_personal_vault && typeof existingProfile.v8_personal_vault === 'object')
                ? existingProfile.v8_personal_vault
                : undefined
        };

        return jsonResponse(
            {
                success: true,
                profile: updatedProfile
            },
            200
        );

    } catch (error) {
        console.error('[memory] Unexpected server error:', error);

        return jsonResponse(
            {
                success: false,
                error: 'Memory processing failed',
                details:
                    error instanceof Error
                        ? error.message
                        : String(error)
            },
            500
        );
    }
}

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------

function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store'
        }
    });
}

function safeStringify(value) {
    try {
        return JSON.stringify(value ?? {});
    } catch {
        return '{}';
    }
}

function safeProviderError(text) {
    try {
        const parsed = JSON.parse(text);

        return (
            parsed?.error?.message ||
            parsed?.error?.code ||
            parsed?.message ||
            'Provider request failed'
        );
    } catch {
        return text.slice(0, 1000) || 'Provider request failed';
    }
}
