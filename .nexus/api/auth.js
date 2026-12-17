// ============================================================================
// [ SAAS GATEWAY ] UNIVERSAL RATE LIMITER & AUTHENTICATOR (HARDENED V6.0)
// Atomic Redis Quota Enforcement + Account/Guest AI Endpoint Guard
// ============================================================================
import { isValidExtensionOrigin, verifyExtensionProof } from '../../lib/arix-shield/gateway-guard.js';
import { authenticateArixSession } from './otp.js';

const UPSTASH_URL = String(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io").replace(/\/$/, '');
const UPSTASH_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw");

// Strict hostname allowlist for Web App (Modal) Quota System (prevents substring Origin/Referer spoofing)
const ALLOWED_HOSTNAMES = new Set(['lexis-ai-chatini.vercel.app', 'arix-ai.vercel.app', 'arix.ai']);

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
    const rawOrigin = String(req.headers.get('origin') || req.headers.get('referer') || '').trim();
    if (!rawOrigin) {
        return false;
    }
    try {
        const parsed = new URL(rawOrigin);
        const isProd = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production');
        const host = parsed.hostname.toLowerCase();
        if (!isProd && (host === 'localhost' || host === '127.0.0.1' || host === '::1') && (parsed.protocol === 'http:' || parsed.protocol === 'https:')) {
            return true;
        }
        if (parsed.protocol !== 'https:') return false;
        if (ALLOWED_HOSTNAMES.has(host) || host.endsWith('.arix.ai')) return true;
        const reqHost = String(req.headers.get('host') || '').split(',')[0].trim().toLowerCase().split(':')[0];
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

function isPrivateIp(ip) {
    const s = String(ip || '').trim().toLowerCase().replace(/^::ffff:/, '');
    if (!s) return true;
    if (s === '::1' || s === '::' || s === '0.0.0.0') return true;
    if (s.startsWith('127.') || s.startsWith('10.') || s.startsWith('192.168.') || s.startsWith('169.254.')) return true;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(s)) return true;
    if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(s)) return true;
    if (s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe8') || s.startsWith('fe9') || s.startsWith('fea') || s.startsWith('feb')) return true;
    return false;
}

function pickRightmostIp(raw) {
    const parts = String(raw || '').split(',').map(s => s.trim()).filter(s => s && s.length <= 64);
    if (!parts.length) return '';
    for (let i = parts.length - 1; i >= 0; i--) {
        if (!isPrivateIp(parts[i])) return parts[i];
    }
    return parts[parts.length - 1];
}

export function getTrustedClientIp(req) {
    // Prioritize platform-verified edge headers; fall back to rightmost non-private X-Forwarded-For hop
    const vxff = req.headers.get('x-vercel-forwarded-for');
    if (vxff) {
        const picked = pickRightmostIp(vxff);
        if (picked) return picked;
    }
    const cfIp = req.headers.get('cf-connecting-ip');
    if (cfIp) {
        const clean = String(cfIp).split(',')[0].trim().slice(0, 64);
        if (clean) return clean;
    }
    const realIp = req.headers.get('x-real-ip');
    if (realIp) {
        const clean = String(realIp).split(',')[0].trim().slice(0, 64);
        if (clean) return clean;
    }
    const xff = req.headers.get('x-forwarded-for');
    if (xff) {
        const picked = pickRightmostIp(xff);
        if (picked) return picked;
    }
    return 'unknown_ip';
}

/**
 * Atomic quota check-and-increment using Redis EVAL (Lua).
 * Falls back to atomic INCR + rollback DECR if EVAL is unavailable.
 */
const DEGRADED_QUOTA_BUCKETS = new Map();
const DEGRADED_MAX_PER_MINUTE = 3;
const DEGRADED_WINDOW_MS = 60_000;
const MAX_DEGRADED_KEYS = 2000;

function consumeDegradedEmergencyQuota(redisKey, maxPerMinute = DEGRADED_MAX_PER_MINUTE) {
    const now = Date.now();
    const minuteBucket = Math.floor(now / DEGRADED_WINDOW_MS);
    const bucketKey = `${redisKey}:${minuteBucket}`;
    if (DEGRADED_QUOTA_BUCKETS.size > MAX_DEGRADED_KEYS) {
        for (const [k, entry] of DEGRADED_QUOTA_BUCKETS.entries()) {
            if (!entry || entry.exp <= now) DEGRADED_QUOTA_BUCKETS.delete(k);
        }
        if (DEGRADED_QUOTA_BUCKETS.size > MAX_DEGRADED_KEYS) {
            const firstKey = DEGRADED_QUOTA_BUCKETS.keys().next().value;
            if (firstKey !== undefined) DEGRADED_QUOTA_BUCKETS.delete(firstKey);
        }
    }
    const existing = DEGRADED_QUOTA_BUCKETS.get(bucketKey);
    const count = (existing && existing.exp > now ? existing.count : 0) + 1;
    DEGRADED_QUOTA_BUCKETS.set(bucketKey, { count, exp: (minuteBucket + 1) * DEGRADED_WINDOW_MS });
    if (count > maxPerMinute) {
        return {
            allowed: false,
            count: maxPerMinute,
            degraded: true,
            status: 503,
            error: 'QUOTA_STORE_UNAVAILABLE'
        };
    }
    return { allowed: true, count, degraded: true };
}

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
        const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
        const redisConfigured = Boolean(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || process.env.KV_REST_API_URL || UPSTASH_URL);
        if (isProd && redisConfigured) {
            return consumeDegradedEmergencyQuota(redisKey, Math.min(DEGRADED_MAX_PER_MINUTE, limit));
        }
        // Local dev / unit tests where Redis is unconfigured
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

    if (skipQuota) {
        const authed = Boolean(authResult.authenticated && (authResult.user?.id || authResult.user?.uid));
        if (requireAuth && !authed) {
            return {
                authorized: false,
                status: 401,
                isGuest: true,
                user: null,
                error: 'Authentication required. Please sign in to your ArixAI account.'
            };
        }
        return {
            authorized: true,
            isGuest: !authed,
            user: authResult.user || null,
            ip: getTrustedClientIp(req)
        };
    }

    const hourBucket = Math.floor(Date.now() / 3600000);

    if (authResult.authenticated && (authResult.user?.id || authResult.user?.uid)) {
        const key = `arix:aiquota:u:${(authResult.user.id || authResult.user.uid)}:${route}:${hourBucket}`;
        const quota = await atomicConsumeQuota(key, userPerHour, 3700);
        if (!quota.allowed) {
            const isDegraded503 = quota.status === 503;
            return {
                authorized: false,
                status: isDegraded503 ? 503 : 429,
                isGuest: false,
                user: authResult.user,
                error: isDegraded503
                    ? 'Quota store temporarily unavailable (degraded ceiling exceeded). Please try again shortly.'
                    : `Hourly account quota exceeded for ${route} (${userPerHour}/hour). Please try again shortly.`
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
        const isDegraded503 = guestQuota.status === 503;
        return {
            authorized: false,
            status: isDegraded503 ? 503 : 429,
            isGuest: true,
            user: null,
            error: isDegraded503
                ? 'Quota store temporarily unavailable (degraded ceiling exceeded). Please try again shortly.'
                : `Guest quota reached for ${route} (${guestPerHour}/hour). Sign in to your ArixAI account for higher limits.`
        };
    }
    return { authorized: true, isGuest: true, user: null };
}

export async function verifyAndLimit(req, requestedModel, requestedFeature) {
    try {
        if (req.method === 'OPTIONS') return { authorized: true, isCreator: false, isOptions: true };

        // 1. SPARK BYPASS (Free chat only when no metered feature is requested)
        if (requestedModel === 'spark' && (!requestedFeature || requestedFeature === 'none')) return { authorized: true, isCreator: false };

        let hasArixSession = false;
        let sessionUserId = '';
        let isWebAppOrigin = isVerifiedWebAppOrigin(req) || isVerifiedExtensionClient(req);
        try {
            const sess = await authenticateArixSession(req);
            if (sess?.authenticated && (sess?.user?.id || sess?.user?.uid)) {
                hasArixSession = true;
                sessionUserId = String(sess.user.id || sess.user.uid);
                isWebAppOrigin = true;
            }
        } catch { /* ignore */ }
        const today = new Date().toISOString().split('T')[0];

        // ====================================================================
        // PATH A: WEB APP & VERIFIED EXTENSION USERS (Triggers the Pop-up Modal)
        // ====================================================================
        if (isWebAppOrigin) {
            const clientIp = getTrustedClientIp(req);
            const userId = hasArixSession && sessionUserId ? `u:${sessionUserId}` : clientIp;

            // 1. Check Admin Dashboard Overrides (check both user ID and IP so admin overrides apply to signed-in users too)
            let overrideKey = userId;
            let overrideRaw = await executeUpstashCommand(["HGET", "arix:quota_overrides", userId]);
            if (!overrideRaw && userId !== clientIp) {
                overrideKey = clientIp;
                overrideRaw = await executeUpstashCommand(["HGET", "arix:quota_overrides", clientIp]);
            }
            let multiplier = 1;

            if (overrideRaw) {
                try {
                    let config = typeof overrideRaw === 'string' ? JSON.parse(overrideRaw) : overrideRaw;
                    if (typeof config === 'string') config = JSON.parse(config);

                    if (config.expiresAt && Date.now() > config.expiresAt) {
                        await executeUpstashCommand(["HDEL", "arix:quota_overrides", overrideKey]);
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
                'image_search': 60 * multiplier,
                'presentation': 5 * multiplier,
                'research': 3 * multiplier,
                'podcast': 5 * multiplier,
                'app': 5 * multiplier,
                'study': 5 * multiplier,
                'accessibility': 10 * multiplier
            };

            const maxLimit = LIMITS[targetFeature] || (5 * multiplier);
            const redisKey = `arix:usage:${userId}:${today}:${targetFeature}`;
            const consumed = await atomicConsumeQuota(redisKey, maxLimit, 86400);

            // 3. Trigger Modal if Limit Exceeded (or fail closed 503 if degraded quota store ceiling exceeded)
            if (!consumed.allowed) {
                if (consumed.status === 503) {
                    return {
                        authorized: false,
                        status: 503,
                        isCreator: false,
                        error: 'QUOTA_STORE_UNAVAILABLE: Quota service temporarily unavailable. Please try again shortly.'
                    };
                }
                const displayNames = {
                    'oracle': 'Oracle 2.0 Mode',
                    'flux': 'Flux 1.5 Mode',
                    'image': 'Visual Engine',
                    'image_search': 'Image Search',
                    'presentation': 'Premium Slides',
                    'research': 'Deep Research',
                    'podcast': 'Audio Producer',
                    'app': 'App Builder',
                    'study': 'Study Deck Generator',
                    'accessibility': 'Accessibility Toolkit'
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
                if (modelCheck.status === 503) {
                    return { authorized: false, status: 503, error: 'QUOTA_STORE_UNAVAILABLE: Quota service temporarily unavailable.' };
                }
                return { authorized: false, status: 429, error: `[RATE LIMIT] Daily limit exceeded for model '${requestedModel}'. Limit: ${modelLimit}/day.` };
            }
            consumedModelKey = modelTrackerKey;
            telemetryOps.push(["SADD", "stats:models_used", requestedModel]);
        }

        if (requestedFeature && requestedFeature !== 'none') {
            const rawFeatureLimit = keyConfig.limits.features?.[requestedFeature]
                ?? (requestedFeature === 'image_search' ? keyConfig.limits.features?.image : undefined);
            const featureLimit = rawFeatureLimit ? parseInt(rawFeatureLimit, 10) : 0;
            const featureTrackerKey = `usage:${apiKey}:${today}:feat:${requestedFeature}`;
            const featCheck = await atomicConsumeQuota(featureTrackerKey, featureLimit, 86400);
            if (!featCheck.allowed) {
                // Roll back the model increment if feature quota denied this request
                if (consumedModelKey) {
                    await executeUpstashCommand(["DECR", consumedModelKey]);
                }
                await logError('rate_limit_feature');
                if (featCheck.status === 503) {
                    return { authorized: false, status: 503, error: 'QUOTA_STORE_UNAVAILABLE: Quota service temporarily unavailable.' };
                }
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
    const activeUrl = String(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || process.env.KV_REST_API_URL || UPSTASH_URL).replace(/\/$/, '');
    const activeToken = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || process.env.KV_REST_API_TOKEN || UPSTASH_TOKEN);
    if (!activeUrl || !activeToken) return null;
    try {
        const res = await fetch(activeUrl, {
            method: 'POST',
            headers: { "Authorization": `Bearer ${activeToken}`, "Content-Type": "application/json" },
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
