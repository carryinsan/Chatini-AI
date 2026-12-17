import { enforceAiEndpointAccess } from './auth.js';

export const config = { runtime: 'edge' };

const REMINDER_TTL_SECONDS = 60 * 60 * 24 * 180; // 180 days

function getRedisConfig() {
    const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || process.env.KV_REST_API_URL || '').trim().replace(/\/+$/, '');
    const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
    return url && token ? { url, token } : null;
}

async function redisCmd(...args) {
    const cfg = getRedisConfig();
    if (!cfg) return { configured: false, result: null };
    const res = await fetch(cfg.url, {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: {
            'Authorization': `Bearer ${cfg.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(args)
    });
    if (!res.ok) return { configured: true, error: `Redis HTTP ${res.status}`, result: null };
    const data = await res.json().catch(() => ({}));
    return { configured: true, result: data?.result ?? null };
}

function getOwnerKey(access, body) {
    if (access.user?.id) return `arix:reminders:user:${String(access.user.id).replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const dev = String(body?.deviceId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (dev) return `arix:reminders:dev:${dev}`;
    return null;
}

function parseValidPositiveTimestamp(ts) {
    if (ts === '' || ts === null || ts === undefined || typeof ts === 'boolean') return null;
    const n = Number(ts);
    return Number.isFinite(n) && n > 0 ? n : null;
}

function getZonedDateParts(ts, timeZone) {
    let tz = String(timeZone || 'UTC').trim() || 'UTC';
    let dtf;
    try {
        dtf = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23'
        });
    } catch {
        tz = 'UTC';
        dtf = new Intl.DateTimeFormat('en-US', {
            timeZone: 'UTC',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23'
        });
    }
    const parts = dtf.formatToParts(new Date(ts));
    const map = {};
    for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = Number(p.value);
    }
    return {
        tz,
        year: map.year,
        month: map.month,
        day: map.day,
        hour: map.hour === 24 ? 0 : map.hour,
        minute: map.minute,
        second: map.second,
        ms: ((ts % 1000) + 1000) % 1000
    };
}

function zonedPartsToEpochMs({ year, month, day, hour, minute, second, ms = 0 }, timeZone) {
    const targetWallUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
    let guess = targetWallUtc;
    for (let i = 0; i < 2; i++) {
        const actual = getZonedDateParts(guess, timeZone);
        const actualWallUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second, ms);
        const diff = actualWallUtc - targetWallUtc;
        if (diff === 0) break;
        guess -= diff;
    }
    return guess;
}

function computeNextOccurrence(timestamp, recurrence, timeZone = 'UTC', customDays = null, forceAdvance = false) {
    const baseTs = parseValidPositiveTimestamp(timestamp);
    if (!baseTs) return null;
    if (!recurrence || recurrence === 'none') return null;

    const now = Date.now();
    let next = baseTs;
    const advanceOnce = (ts) => {
        const parts = getZonedDateParts(ts, timeZone);
        const cal = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
        if (recurrence === 'daily') {
            cal.setUTCDate(cal.getUTCDate() + 1);
        } else if (recurrence === 'weekly') {
            cal.setUTCDate(cal.getUTCDate() + 7);
        } else if (recurrence === 'monthly') {
            const origDay = cal.getUTCDate();
            cal.setUTCDate(1);
            cal.setUTCMonth(cal.getUTCMonth() + 1);
            const maxDay = new Date(Date.UTC(cal.getUTCFullYear(), cal.getUTCMonth() + 1, 0)).getUTCDate();
            cal.setUTCDate(Math.min(origDay, maxDay));
        } else if (recurrence === 'weekdays') {
            cal.setUTCDate(cal.getUTCDate() + 1);
            while (cal.getUTCDay() === 0 || cal.getUTCDay() === 6) {
                cal.setUTCDate(cal.getUTCDate() + 1);
            }
        } else if (recurrence === 'custom' && Number.isFinite(Number(customDays)) && Number(customDays) > 0) {
            cal.setUTCDate(cal.getUTCDate() + Math.min(365, Math.max(1, Math.round(Number(customDays)))));
        } else {
            return null;
        }
        return zonedPartsToEpochMs({
            year: cal.getUTCFullYear(),
            month: cal.getUTCMonth() + 1,
            day: cal.getUTCDate(),
            hour: parts.hour,
            minute: parts.minute,
            second: parts.second,
            ms: parts.ms
        }, parts.tz);
    };

    let guard = 0;
    if (forceAdvance) {
        const stepped = advanceOnce(next);
        if (!stepped) return null;
        next = stepped;
        guard++;
    }
    while (next <= now && guard < 400) {
        const stepped = advanceOnce(next);
        if (!stepped) return null;
        next = stepped;
        guard++;
    }
    return next;
}

function detectRecurrenceFromPrompt(prompt) {
    const p = String(prompt || '').toLowerCase();
    if (/\b(every\s*day|daily)\b/.test(p)) return { recurrence: 'daily', customDays: null };
    if (/\b(every\s*week|weekly)\b/.test(p)) return { recurrence: 'weekly', customDays: null };
    if (/\b(every\s*month|monthly)\b/.test(p)) return { recurrence: 'monthly', customDays: null };
    if (/\b(weekdays?|mon(?:day)?\s*[-to]+\s*fri(?:day)?)\b/.test(p)) return { recurrence: 'weekdays', customDays: null };
    const m = p.match(/every\s+(\d{1,3})\s+days?/);
    if (m) return { recurrence: 'custom', customDays: Number(m[1]) };
    return { recurrence: 'none', customDays: null };
}

async function loadServerReminders(ownerKey) {
    if (!ownerKey) return { configured: false, reminders: [] };
    const r = await redisCmd('GET', ownerKey);
    if (!r.configured) return { configured: false, reminders: [] };
    try {
        const parsed = r.result ? JSON.parse(r.result) : [];
        return { configured: true, reminders: Array.isArray(parsed) ? parsed : [] };
    } catch (_) {
        return { configured: true, reminders: [] };
    }
}

async function saveServerReminders(ownerKey, reminders) {
    if (!ownerKey) return false;
    const trimmed = (Array.isArray(reminders) ? reminders : []).slice(0, 100);
    const r = await redisCmd('SET', ownerKey, JSON.stringify(trimmed), 'EX', String(REMINDER_TTL_SECONDS));
    return Boolean(r.configured && !r.error);
}

function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
        status,
        headers: { 'Content-Type': 'application/json' }
    });
}

export default async function handler(req) {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    try {
        const access = await enforceAiEndpointAccess(req, { route: 'task', userPerHour: 60, guestPerHour: 12 });
        if (!access.authorized) {
            return jsonResponse({ success: false, error: access.error }, access.status || 401);
        }

        const body = await req.json().catch(() => ({}));
        const action = String(body?.action || 'parse').toLowerCase();
        const ownerKey = getOwnerKey(access, body);

        // Persistent server-side reminder CRUD actions (Priority 5)
        if (action === 'list') {
            const loaded = await loadServerReminders(ownerKey);
            const now = Date.now();
            let changed = false;
            const due = [];
            const reminders = loaded.reminders.map(rem => {
                if (!rem || rem.completed) return rem;
                const ts = Number(rem.timestamp);
                if (Number.isFinite(ts) && ts <= now) {
                    due.push({ ...rem });
                    if (rem.recurrence && rem.recurrence !== 'none') {
                        const nextTs = computeNextOccurrence(ts, rem.recurrence, rem.timeZone, rem.customDays);
                        if (nextTs && nextTs > now) {
                            changed = true;
                            return { ...rem, lastTriggeredAt: ts, timestamp: nextTs, updatedAt: now };
                        }
                    }
                }
                return rem;
            });
            if (changed && loaded.configured) await saveServerReminders(ownerKey, reminders);
            return jsonResponse({ success: true, persistedServerSide: loaded.configured, reminders, due });
        }

        if (action === 'upsert' || action === 'snooze' || action === 'complete' || action === 'delete') {
            const loaded = await loadServerReminders(ownerKey);
            let reminders = loaded.reminders;
            const targetId = String(body?.id || body?.reminder?.id || '').trim();
            if (!targetId) return jsonResponse({ success: false, error: 'Missing reminder id.' }, 400);

            if (action === 'delete') {
                reminders = reminders.filter(r => String(r?.id) !== targetId);
            } else if (action === 'complete') {
                reminders = reminders.map(r => {
                    if (String(r?.id) !== targetId) return r;
                    if (r.recurrence && r.recurrence !== 'none') {
                        const nextTs = computeNextOccurrence(r.timestamp, r.recurrence, r.timeZone, r.customDays, true);
                        if (nextTs) return { ...r, lastCompletedAt: Date.now(), timestamp: nextTs, updatedAt: Date.now() };
                    }
                    return { ...r, completed: true, completedAt: Date.now(), updatedAt: Date.now() };
                });
            } else if (action === 'snooze') {
                const mins = Math.min(1440, Math.max(1, Number(body?.minutes) || 15));
                reminders = reminders.map(r => String(r?.id) === targetId
                    ? { ...r, timestamp: Date.now() + mins * 60000, snoozeCount: (r.snoozeCount || 0) + 1, updatedAt: Date.now() }
                    : r);
            } else if (action === 'upsert' && body?.reminder && typeof body.reminder === 'object') {
                const rec = {
                    id: targetId,
                    task: String(body.reminder.task || '').slice(0, 300),
                    timestamp: parseValidPositiveTimestamp(body.reminder.timestamp) ?? (Date.now() + 3600000),
                    recurrence: String(body.reminder.recurrence || 'none'),
                    customDays: body.reminder.customDays || null,
                    timeZone: String(body.reminder.timeZone || 'UTC').slice(0, 64),
                    projectId: body.reminder.projectId ? String(body.reminder.projectId).slice(0, 80) : null,
                    origin: String(body.reminder.origin || 'user_requested'),
                    completed: Boolean(body.reminder.completed),
                    updatedAt: Date.now()
                };
                const idx = reminders.findIndex(r => String(r?.id) === targetId);
                if (idx >= 0) reminders[idx] = { ...reminders[idx], ...rec };
                else reminders.push(rec);
            }

            const persisted = loaded.configured ? await saveServerReminders(ownerKey, reminders) : false;
            return jsonResponse({ success: true, persistedServerSide: persisted, reminders });
        }

        // Default action === 'parse': parse natural-language reminder & persist server-side
        const { prompt, clientTime, timeZone, projectId } = body;
        if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000) {
            return jsonResponse({ success: false, error: 'Prompt must be 1-2000 characters.' }, 400);
        }

        const GROQ_KEY = process.env.GROQ_API_KEY ? process.env.GROQ_API_KEY.replace(/[\r\n\s]/g, '') : null;
        if (!GROQ_KEY) throw new Error('Missing Groq API Key');

        const safeClientTime = parseValidPositiveTimestamp(clientTime) ?? Date.now();
        const safeTimeZone = String(timeZone || 'UTC').slice(0, 64);

        const systemPrompt = `You are a strict, hyper-intelligent time-parsing Sentinel Agent.
The user's current local timestamp is ${safeClientTime} (Unix MS). Their Timezone is: ${safeTimeZone}.
Extract the exact task description, calculate the exact future Unix timestamp in milliseconds for the next trigger, and identify recurrence ("none", "daily", "weekly", "monthly", "weekdays", or "custom").
If they do not specify a time, default to 1 hour from the current timestamp.
Output STRICTLY valid JSON with no markdown:
{"task": "Exact task to remind them of", "timestamp": 1718293829000, "recurrence": "none"}`;

        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            signal: AbortSignal.timeout(15000),
            headers: { 'Authorization': `Bearer ${GROQ_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: 'openai/gpt-oss-20b',
                response_format: { type: 'json_object' },
                temperature: 0.1,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: prompt }
                ]
            })
        });

        if (!res.ok) throw new Error('Groq API parsing failed');

        const data = await res.json();
        const rawContent = data?.choices?.[0]?.message?.content;
        if (!rawContent) throw new Error('Empty Groq response');
        const parsed = JSON.parse(rawContent);
        const fallbackRec = detectRecurrenceFromPrompt(prompt);
        const recurrence = ['none', 'daily', 'weekly', 'monthly', 'weekdays', 'custom'].includes(parsed.recurrence)
            ? parsed.recurrence
            : fallbackRec.recurrence;
        const safeTask = String(parsed.task || prompt).trim().slice(0, 300);
        const triggerTs = parseValidPositiveTimestamp(parsed.timestamp) ?? (safeClientTime + 3600000);

        const reminder = {
            id: 'tsk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
            task: safeTask,
            timestamp: triggerTs,
            recurrence,
            customDays: fallbackRec.customDays,
            timeZone: safeTimeZone,
            projectId: projectId ? String(projectId).slice(0, 80) : null,
            origin: 'user_requested',
            completed: false,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        // Duplicate prevention & server-side persistence
        let persistedServerSide = false;
        if (ownerKey) {
            const loaded = await loadServerReminders(ownerKey);
            if (loaded.configured) {
                const duplicate = loaded.reminders.find(r =>
                    !r.completed &&
                    String(r.task || '').toLowerCase() === safeTask.toLowerCase() &&
                    Math.abs(Number(r.timestamp) - triggerTs) < 60000
                );
                if (duplicate) {
                    return jsonResponse({
                        success: true,
                        duplicate: true,
                        persistedServerSide: true,
                        task: duplicate.task,
                        timestamp: duplicate.timestamp,
                        recurrence: duplicate.recurrence || recurrence,
                        reminder: duplicate
                    });
                }
                loaded.reminders.push(reminder);
                persistedServerSide = await saveServerReminders(ownerKey, loaded.reminders);
            }
        }

        return jsonResponse({
            success: true,
            task: reminder.task,
            timestamp: reminder.timestamp,
            recurrence: reminder.recurrence,
            customDays: reminder.customDays,
            persistedServerSide,
            reminder
        });
    } catch (e) {
        return jsonResponse({ success: false, error: e.message }, 500);
    }
}
