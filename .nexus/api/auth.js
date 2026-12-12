// ============================================================================
// [ SAAS GATEWAY ] UNIVERSAL RATE LIMITER & AUTHENTICATOR (HARDENED V6.0)
// Atomic Redis Quota Enforcement + Account/Guest AI Endpoint Guard
// ============================================================================
import { isValidExtensionOrigin, verifyExtensionProof } from '../../lib/arix-shield/gateway-guard.js';
import { authenticateArixSession } from './otp.js';

const UPSTASH_URL = String(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io").replace(/\/$/, '');
const UPSTASH_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw");

// Strict hostname allowlist for Web App (Modal) Quota System (prevents substring Origin/Referer spoofing)
const ALLOWED_HOSTNAMES = new Set(['arix-ai.vercel.app', 'arix.ai', 'localhost', '127.0.0.1', '::1']);

// Atomic Redis Lua script: checks limit and increments only when current < limit (eliminates race conditions)
const ATOMIC_CHECK_AND_INCR_LUA = `
local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
local lim = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])
if cur >= lim then
  return {0, cur}
end
local nextVal = redis.call('INCR', KEYS[1])
if nextVal == 1 then
  redis.call('EXPIRE', KEYS[1], ttl)
end
return {1, nextVal}
`;

function isVerifiedExtensionClient(req) {
    const rawOrigin = String(req.headers.get('origin') || '').trim();
    if (!rawOrigin || !isValidExtensionOrigin(rawOrigin)) return false;
    return verifyExtensionProof(req.headers);
}

export function isVerifiedWebAppOrigin(req) {
    const secFetchSite = String(req.headers.get('sec-fetch-site') || '').trim().toLowerCase();
    const rawOrigin = String(req.headers.get('origin') || req.headers.get('referer') || '').trim();
    if (!rawOrigin) {
        return secFetchSite === 'same-origin';
    }
    try {
        const parsed = new URL(rawOrigin);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
        const host = parsed.hostname.toLowerCase();
        if (ALLOWED_HOSTNAMES.has(host) || host.endsWith('.arix.ai')) return true;
        const reqHost = String(req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim().toLowerCase().split(':')[0];
        if (reqHost && host === reqHost) return true;
        if (req.url) {
            try {
                if (parsed.origin === new URL(req.url).origin) return true;
            } catch { /* ignore */ }
        }
        const extra = String(process.env.ARIX_ALLOWED_ORIGINS || '')
            .split(',')
            .map(s => s.trim().toLowerCase())
            .filter(Boolean);
        return extra.includes(parsed.origin.toLowerCase()) || extra.includes(host);
    } catch {
        return false;
    }
}

export function getTrustedClientIp(req) {
    // Prioritize Vercel-verified headers over spoofable x-forwarded-for
    const raw = req.headers.get('x-real-ip')
        || req.headers.get('x-vercel-forwarded-for')
        || req.headers.get('x-forwarded-for')
        || 'unknown_ip';
    return String(raw).split(',')[0].trim().slice(0, 64) || 'unknown_ip';
}

/**
 * Atomic quota check-and-increment using Redis EVAL (Lua).
 * Falls back to atomic INCR + rollback DECR if EVAL is unavailable.
 */
async function atomicConsumeQuota(redisKey, limit, ttlSeconds = 86400) {
    if (limit <= 0) return { allowed: false, count: 0 };
    const evalRes = await executeUpstashCommand([
        'EVAL', ATOMIC_CHECK_AND_INCR_LUA, '1', redisKey, String(limit), String(ttlSeconds)
    ]);
    if (Array.isArray(evalRes) && evalRes.length >= 2) {
        return { allowed: Number(evalRes[0]) === 1, count: Number(evalRes[1]) };
    }
    // Atomic INCR fallback with rollback if limit exceeded
    const nextVal = await executeUpstashCommand(['INCR', redisKey]);
    if (typeof nextVal !== 'number') {
        // Fail open only if Redis is completely unreachable in local dev
        return { allowed: true, count: 0, degraded: true };
    }
    if (nextVal === 1) {
        await executeUpstashCommand(['EXPIRE', redisKey, String(ttlSeconds)]);
    }
    if (nextVal > limit) {
        await executeUpstashCommand(['DECR', redisKey]);
        return { allowed: false, count: nextVal - 1 };
    }
    return { allowed: true, count: nextVal };
}

/**
 * Account-level authorization & per-account / strict-guest quota enforcement
 * for expensive AI endpoints (memory, brain-map, study-deck, task, taskplanner).
 */
export async function enforceAiEndpointAccess(req, {
    route = 'ai',
    userPerHour = 60,
    guestPerHour = 10,
    requireAuth = false,
    skipQuota = false
} = {}) {
    if (req.method === 'OPTIONS') return { authorized: true, isGuest: false, user: null };

    let authResult = { authenticated: false, user: null, session: null };
    try {
        authResult = await authenticateArixSession(req);
    } catch {
        authResult = { authenticated: false, user: null, session: null };
    }

    if (skipQuota || route === 'pilot' || route === 'klyq') {
        return {
            authorized: true,
            isGuest: !(authResult.authenticated && authResult.user?.id),
            user: authResult.user || null,
            ip: getTrustedClientIp(req)
        };
    }

    const hourBucket = Math.floor(Date.now() / 3600000);

    if (authResult.authenticated && authResult.user?.id) {
        const key = `arix:aiquota:u:${authResult.user.id}:${route}:${hourBucket}`;
        const quota = await atomicConsumeQuota(key, userPerHour, 3700);
        if (!quota.allowed) {
            return {
                authorized: false,
                status: 429,
                isGuest: false,
                user: authResult.user,
                error: `Hourly account quota exceeded for ${route} (${userPerHour}/hour). Please try again shortly.`
            };
        }
        return { authorized: true, isGuest: false, user: authResult.user };
    }

    if (requireAuth) {
        return {
            authorized: false,
            status: 401,
            isGuest: true,
            user: null,
            error: 'Authentication required. Please sign in to your ArixAI account.'
        };
    }

    // Explicit guest mode: allowed ONLY from verified first-party web/extension origins with tight IP cap
    const trustedOrigin = isVerifiedWebAppOrigin(req) || isVerifiedExtensionClient(req);
    if (!trustedOrigin || guestPerHour <= 0) {
        return {
            authorized: false,
            status: 401,
            isGuest: true,
            user: null,
            error: 'Sign in to your ArixAI account to access this AI endpoint.'
        };
    }

    const ip = getTrustedClientIp(req);
    const guestKey = `arix:aiquota:g:${ip}:${route}:${hourBucket}`;
    const guestQuota = await atomicConsumeQuota(guestKey, guestPerHour, 3700);
    if (!guestQuota.allowed) {
        return {
            authorized: false,
            status: 429,
            isGuest: true,
            user: null,
            error: `Guest quota reached for ${route} (${guestPerHour}/hour). Sign in to your ArixAI account for higher limits.`
        };
    }
    return { authorized: true, isGuest: true, user: null };
}

export async function verifyAndLimit(req, requestedModel, requestedFeature) {
    try {
        if (req.method === 'OPTIONS') return { authorized: true, isCreator: false, isOptions: true };

        // 1. SPARK BYPASS (Always 100% Free & Unlimited for Everyone)
        if (requestedModel === 'spark') return { authorized: true, isCreator: false };

        let hasArixSession = false;
        let isWebAppOrigin = isVerifiedWebAppOrigin(req) || isVerifiedExtensionClient(req);
        if (!isWebAppOrigin) {
            try {
                const sess = await authenticateArixSession(req);
                if (sess?.authenticated && sess?.user?.id) {
                    hasArixSession = true;
                    isWebAppOrigin = true;
                }
            } catch { /* ignore */ }
        }
        const today = new Date().toISOString().split('T')[0];

        // ====================================================================
        // PATH A: WEB APP & VERIFIED EXTENSION USERS (Triggers the Pop-up Modal)
        // ====================================================================
        if (isWebAppOrigin) {
            const userId = getTrustedClientIp(req);

            // 1. Check Admin Dashboard Overrides
            const overrideRaw = await executeUpstashCommand(["HGET", "arix:quota_overrides", userId]);
            let multiplier = 1;

            if (overrideRaw) {
                try {
                    let config = typeof overrideRaw === 'string' ? JSON.parse(overrideRaw) : overrideRaw;
                    if (typeof config === 'string') config = JSON.parse(config);

                    if (config.expiresAt && Date.now() > config.expiresAt) {
                        await executeUpstashCommand(["HDEL", "arix:quota_overrides", userId]);
                    } else {
                        if (config.type === 'blocked') return { authorized: false, error: "QUOTA_EXCEEDED | Feature: Account Suspended | Contact: thestarsofstarsptpn@gmail.com" };
                        if (config.type === 'unlimited') {
                            await executeUpstashCommand(["INCR", "stats:total_success"]);
                            return { authorized: true, isCreator: true };
                        }
                        if (config.type === 'premium_2x') multiplier = 2;
                        if (config.type === 'premium_10x') multiplier = 10;
                    }
                } catch (e) { console.error("Override Parse Error", e); }
            }

            // 2. Strict Usage Limits Matrix (atomic consume)
            const targetFeature = (requestedFeature && requestedFeature !== 'none') ? requestedFeature : requestedModel;
            const LIMITS = {
                'oracle': 2 * multiplier,
                'flux': 5 * multiplier,
                'image': 5 * multiplier,
                'presentation': 5 * multiplier,
                'research': 3 * multiplier,
                'podcast': 5 * multiplier,
                'app': 5 * multiplier,
                'study': 5 * multiplier
            };

            const maxLimit = LIMITS[targetFeature] || (5 * multiplier);
            const redisKey = `arix:usage:${userId}:${today}:${targetFeature}`;
            const consumed = await atomicConsumeQuota(redisKey, maxLimit, 86400);

            // 3. Trigger Modal if Limit Exceeded
            if (!consumed.allowed) {
                const displayNames = {
                    'oracle': 'Oracle 2.0 Mode',
                    'flux': 'Flux 1.5 Mode',
                    'image': 'Visual Engine',
                    'presentation': 'Premium Slides',
                    'research': 'Deep Research',
                    'podcast': 'Audio Producer',
                    'app': 'App Builder',
                    'study': 'Study Deck Generator'
                };
                const fName = displayNames[targetFeature] || 'Premium Feature';

                return {
                    authorized: false,
                    isCreator: false,
                    error: `QUOTA_EXCEEDED | Feature: ${fName} | Contact: thestarsofstarsptpn@gmail.com`
                };
            }

            await executeUpstashCommand(["INCR", "stats:total_success"]);
            return { authorized: true, isCreator: false };
        }

        // ====================================================================
        // PATH B: EXTERNAL DEVELOPERS (Requires 'Arix-' API Key — Atomic Quota)
        // ====================================================================
        const authHeader = req.headers.get('authorization');
        if (!authHeader) {
            await logError('missing_key');
            return { authorized: false, status: 401, error: "Authentication missing. Send 'Authorization: Bearer Arix-...'" };
        }

        let rawKey = authHeader.replace(/^Bearer\s+/i, '').trim();
        let apiKey = rawKey.replace(/[^a-zA-Z0-9-]/g, '');
        if (apiKey.startsWith('Arix') && !apiKey.startsWith('Arix-')) apiKey = apiKey.replace('Arix', 'Arix-');

        if (!apiKey.startsWith('Arix-') || apiKey.length < 15) {
            await logError('invalid_format');
            return { authorized: false, status: 401, error: "Invalid Arix API Key format." };
        }

        const keyData = await executeUpstashCommand(["GET", `apikey:${apiKey}`]);

        if (!keyData) {
            await logError('invalid_key');
            return { authorized: false, status: 401, error: "Invalid or unrecognized Arix API Key." };
        }

        let keyConfig;
        try {
            keyConfig = typeof keyData === 'string' ? JSON.parse(keyData) : keyData;
            if (typeof keyConfig === 'string') keyConfig = JSON.parse(keyConfig);
        } catch (e) {
            await logError('corrupt_key_data');
            return { authorized: false, status: 500, error: "API Key payload corrupted. Contact admin." };
        }

        if (!keyConfig || !keyConfig.limits) return { authorized: false, status: 500, error: "API Key missing limits configuration." };
        if (keyConfig.status === 'blocked') {
            await logError('blocked_account');
            return { authorized: false, status: 403, error: "This Arix Account has been suspended by the Administrator." };
        }

        const telemetryOps = [];
        let consumedModelKey = null;

        if (requestedModel && requestedModel !== 'none') {
            const modelLimit = keyConfig.limits.models?.[requestedModel] ? parseInt(keyConfig.limits.models[requestedModel], 10) : 0;
            const modelTrackerKey = `usage:${apiKey}:${today}:model:${requestedModel}`;
            const modelCheck = await atomicConsumeQuota(modelTrackerKey, modelLimit, 86400);
            if (!modelCheck.allowed) {
                await logError('rate_limit_model');
                return { authorized: false, status: 429, error: `[RATE LIMIT] Daily limit exceeded for model '${requestedModel}'. Limit: ${modelLimit}/day.` };
            }
            consumedModelKey = modelTrackerKey;
            telemetryOps.push(["SADD", "stats:models_used", requestedModel]);
        }

        if (requestedFeature && requestedFeature !== 'none') {
            const featureLimit = keyConfig.limits.features?.[requestedFeature] ? parseInt(keyConfig.limits.features[requestedFeature], 10) : 0;
            const featureTrackerKey = `usage:${apiKey}:${today}:feat:${requestedFeature}`;
            const featCheck = await atomicConsumeQuota(featureTrackerKey, featureLimit, 86400);
            if (!featCheck.allowed) {
                // Roll back the model increment if feature quota denied this request
                if (consumedModelKey) {
                    await executeUpstashCommand(["DECR", consumedModelKey]);
                }
                await logError('rate_limit_feature');
                return { authorized: false, status: 429, error: `[RATE LIMIT] Daily limit exceeded for feature '${requestedFeature}'. Limit: ${featureLimit}/day.` };
            }
            telemetryOps.push(["SADD", "stats:features_used", requestedFeature]);
        }

        const endUserDeviceId = String(req.headers.get('x-end-user-device-id') || req.headers.get('user-agent') || 'anonymous_end_user').slice(0, 128);
        telemetryOps.push(["INCR", "stats:total_requests"], ["INCR", "stats:total_success"], ["SADD", `dev_users:${apiKey}`, endUserDeviceId]);

        // Await telemetry/usage persistence before authorizing
        await executeUpstashPipeline(telemetryOps);

        return { authorized: true, isCreator: false, accountData: keyConfig };

    } catch (e) {
        console.error("Auth Exception:", e);
        return { authorized: false, status: 500, error: "Arix Authentication Service Timed Out." };
    }
}

async function executeUpstashCommand(commandArray) {
    if (!UPSTASH_URL || !UPSTASH_TOKEN) return null;
    try {
        const res = await fetch(UPSTASH_URL, {
            method: 'POST',
            headers: { "Authorization": `Bearer ${UPSTASH_TOKEN}`, "Content-Type": "application/json" },
            body: JSON.stringify(commandArray),
            signal: AbortSignal.timeout(8000)
        });
        if (!res.ok) return null;
        const data = await res.json();
        return data.result;
    } catch {
        return null;
    }
}

async function executeUpstashPipeline(pipelineArray) {
    if (!UPSTASH_URL || !UPSTASH_TOKEN || !pipelineArray.length) return null;
    try {
        const res = await fetch(`${UPSTASH_URL}/pipeline`, {
            method: 'POST',
            headers: { "Authorization": `Bearer ${UPSTASH_TOKEN}`, "Content-Type": "application/json" },
            body: JSON.stringify(pipelineArray),
            signal: AbortSignal.timeout(8000)
        });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    }
}

async function logError(type) {
    await executeUpstashPipeline([
        ["INCR", "stats:total_requests"],
        ["INCR", "stats:total_errors"],
        ["INCR", `stats:errors:${type}`]
    ]);
}

export default async function handler(req) {
    const json = (payload, status = 200) => new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
        }
    });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (req.method === 'GET') {
        return json({ ok: true, service: 'arix-auth', status: 'active' });
    }
    if (req.method !== 'POST') {
        return json({ ok: false, error: 'Method not allowed.' }, 405);
    }
    let body = {};
    try {
        body = await req.json();
    } catch {
        return json({ ok: false, error: 'Invalid JSON request body.' }, 400);
    }
    const model = String(body?.model || 'spark').slice(0, 64);
    const feature = String(body?.feature || 'none').slice(0, 64);
    const check = await verifyAndLimit(req, model, feature);
    if (!check.authorized) {
        return json({ ok: false, authorized: false, error: check.error || 'Unauthorized' }, check.status || 429);
    }
    return json({ ok: true, authorized: true, isCreator: Boolean(check.isCreator) });
}
