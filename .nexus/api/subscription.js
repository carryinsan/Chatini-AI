function safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const enc = new TextEncoder();
    const ba = enc.encode(a);
    const bb = enc.encode(b);
    const len = Math.max(ba.length, bb.length);
    let diff = ba.length ^ bb.length;
    for (let i = 0; i < len; i++) {
        diff |= (ba[i] || 0) ^ (bb[i] || 0);
    }
    return diff === 0;
}

export const config = {
    runtime: 'edge',
};

// Upstash Redis Credentials (env overrides supported)
const DEFAULT_UPSTASH_URL = "https://immortal-eagle-36171.upstash.io";
const DEFAULT_UPSTASH_TOKEN = "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw";

function getRedisCredentials() {
    const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || DEFAULT_UPSTASH_URL).replace(/[\r\n\s]/g, '');
    const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || DEFAULT_UPSTASH_TOKEN).replace(/[\r\n\s]/g, '');
    return { url, token };
}

async function redisCommand(commandArray) {
    const { url, token } = getRedisCredentials();
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(commandArray),
        signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) throw new Error(`Redis Error: ${res.status}`);
    const data = await res.json();
    return data.result;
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

function getTrustedIp(req) {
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

function sanitizeText(val, maxLen) {
    return String(val || '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

const ALLOWED_OVERRIDE_TYPES = new Set(['reset', 'blocked', 'unlimited', 'premium_2x', 'premium_10x']);

export default async function handler(req) {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    try {
        const body = await req.json().catch(() => ({}));
        const { action, password, userId, message, overrideType, expirationHours } = body || {};
        const ADMIN_PASS = String(process.env.ARIX_ADMIN_PASSWORD || "").trim();

        // ========================================================================
        // PUBLIC ACTION: User requests more limits directly from App Modal
        // ========================================================================
        if (action === 'request_limit') {
            const pureIp = getTrustedIp(req);
            const cleanMessage = sanitizeText(message, 500);
            const cleanDevice = sanitizeText(userId || 'Unknown', 100);
            if (!cleanMessage) {
                return new Response(JSON.stringify({ success: false, error: "Message is required." }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            const requestPayload = {
                id: 'req_' + crypto.randomUUID().slice(0, 12),
                userId: pureIp,
                message: `${cleanMessage} [Local Device: ${cleanDevice}]`,
                timestamp: Date.now(),
                status: 'pending'
            };
            await redisCommand(["LPUSH", "arix:subscription_requests", JSON.stringify(requestPayload)]);
            await redisCommand(["LTRIM", "arix:subscription_requests", "0", "499"]);
            return new Response(JSON.stringify({ success: true, message: "Request sent to admin queue." }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // ========================================================================
        // ADMIN ACTIONS: Require Master Password
        // ========================================================================
        if (!ADMIN_PASS || !safeEqual(password, ADMIN_PASS)) {
            return new Response(JSON.stringify({ success: false, error: "Unauthorized. Invalid Admin Password." }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // 1. Fetch Pending Requests
        if (action === 'get_requests') {
            const rawData = await redisCommand(["LRANGE", "arix:subscription_requests", "0", "499"]);
            const requests = Array.isArray(rawData)
                ? rawData.map(r => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean)
                : [];

            const overridesRaw = await redisCommand(["HGETALL", "arix:quota_overrides"]);
            let activeOverrides = {};
            if (Array.isArray(overridesRaw) && overridesRaw.length > 0) {
                for (let i = 0; i < overridesRaw.length; i += 2) {
                    try {
                        activeOverrides[overridesRaw[i]] = JSON.parse(overridesRaw[i + 1]);
                    } catch { /* skip corrupt entry */ }
                }
            }

            return new Response(JSON.stringify({ success: true, requests, activeOverrides }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // 2. Set User Override (Block, Increase, Decrease)
        if (action === 'set_override') {
            const safeUserId = sanitizeText(userId, 128);
            if (!safeUserId || !ALLOWED_OVERRIDE_TYPES.has(overrideType)) {
                return new Response(JSON.stringify({ success: false, error: "Invalid userId or overrideType." }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            if (overrideType === 'reset') {
                await redisCommand(["HDEL", "arix:quota_overrides", safeUserId]);
                return new Response(JSON.stringify({ success: true, message: "User reset to default limits." }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            const hrs = Number(expirationHours);
            const safeHours = Number.isFinite(hrs) && hrs > 0 && hrs <= 8760 ? hrs : null;

            const overridePayload = {
                type: overrideType,
                timestamp: Date.now(),
                expiresAt: safeHours ? Date.now() + (safeHours * 3600000) : null
            };

            await redisCommand(["HSET", "arix:quota_overrides", safeUserId, JSON.stringify(overridePayload)]);
            return new Response(JSON.stringify({ success: true, message: `User ${safeUserId} set to ${overrideType}.` }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // 3. Dismiss/Delete Request
        if (action === 'delete_request') {
            if (typeof message !== 'string' || !message) {
                return new Response(JSON.stringify({ success: false, error: "Missing request payload to delete." }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            await redisCommand(["LREM", "arix:subscription_requests", "0", message]);
            return new Response(JSON.stringify({ success: true }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({ success: false, error: "Invalid Action" }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch {
        return new Response(JSON.stringify({ success: false, error: "Subscription service error. Please try again." }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
