import { enforceAiEndpointAccess } from './auth.js';

export const config = {
    runtime: 'edge',
};

function sanitizeJSON(str) {
    const firstBrace = str.indexOf('{');
    const lastBrace = str.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1) throw new Error("No JSON object found in AI response.");
    return JSON.parse(str.substring(firstBrace, lastBrace + 1));
}

async function fetchStudyBlueprint(prompt, keys) {
    let finalError = "";
    const systemInstruction = `You are ArixAI, an elite Academic Tutor.
Convert the provided material into a high-yield Study Deck containing key facts and definitions.

CRITICAL: Output ONLY a valid JSON object. No markdown, no \`\`\`json.
SCHEMA:
{
  "deckName": "Name of the topic",
  "cards": [
    { "q": "Question text here?", "a": "Clear, concise answer here.", "hint": "A subtle hint for the user." }
  ]
}`;

    const payload = {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", maxOutputTokens: 8192, temperature: 0.2 },
        safetySettings: [
            { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
        ]
    };

    for (let i = 0; i < keys.length; i++) {
        const currentKey = keys[i].replace(/[\r\n\s]/g, '');
        const streamUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${currentKey}`;
        
        try {
            const res = await fetch(streamUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(25000) });
            if (res.ok) {
                const data = await res.json();
                const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (txt) return txt;
                finalError = 'Empty response from Gemini API';
            } else {
                finalError = await res.text();
                if (res.status === 429 || res.status === 503) continue;
                break; 
            }
        } catch (e) {
            finalError = e.message;
        }
    }
    throw new Error(`Gemini Pipeline Failed: ${finalError}`);
}

export default async function handler(req) {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    try {
        const access = await enforceAiEndpointAccess(req, { route: 'study-deck', userPerHour: 30, guestPerHour: 5 });
        if (!access.authorized) {
            return new Response(JSON.stringify({ success: false, error: access.error }), { status: access.status || 401, headers: { 'Content-Type': 'application/json' } });
        }
        const body = (await req.json().catch(() => ({}))) || {};
        const rawTextContext = body.textContext;
        const textContext = typeof rawTextContext === 'string'
            ? rawTextContext
            : (rawTextContext === null || rawTextContext === undefined ? '' : JSON.stringify(rawTextContext));
        if (textContext.length > 60000) {
            return new Response(JSON.stringify({ success: false, error: 'textContext exceeds maximum size limit.' }), { status: 413, headers: { 'Content-Type': 'application/json' } });
        }
        const GEMINI_KEYS = [
            process.env.GEMINI_API_KEY_1,
            process.env.GEMINI_API_KEY_2,
            process.env.GEMINI_API_KEY_3,
            process.env.GEMINI_API_KEY
        ].filter(Boolean);

        if (GEMINI_KEYS.length === 0) throw new Error("Server missing Gemini API keys.");
        if (!textContext.trim()) throw new Error("No context provided for study extraction.");

        const safeContext = textContext.length > 80000 ? textContext.substring(0, 80000) + "\n[TRUNCATED]" : textContext;

        const rawJSON = await fetchStudyBlueprint(safeContext, GEMINI_KEYS);
        const deckData = sanitizeJSON(rawJSON);

        return new Response(JSON.stringify({ success: true, data: deckData }), {
            status: 200, headers: { 'Content-Type': 'application/json' }
        });
    } catch (error) {
        return new Response(JSON.stringify({ success: false, error: error.message }), {
            status: 500, headers: { 'Content-Type': 'application/json' }
        });
    }
}
