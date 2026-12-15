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

export default async function handler(req) {
    if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });

    try {
        const body = await req.json().catch(() => ({}));
        const secretKey = body?.secretKey;

        // Hardcoded Master Password (env override supported)
        const MASTER_PASSWORD = String(process.env.ARIX_ADMIN_PASSWORD || "").trim();

        if (!MASTER_PASSWORD || !safeEqual(secretKey, MASTER_PASSWORD)) {
            return new Response(JSON.stringify({ error: "Unauthorized. Invalid Master Key." }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const RAW_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io";
        const RAW_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw";

        const UPSTASH_URL = RAW_URL.trim().replace(/\/$/, '');
        const UPSTASH_TOKEN = RAW_TOKEN.trim();

        if (!UPSTASH_URL.startsWith('https://')) {
            return new Response(JSON.stringify({ error: "Telemetry storage configuration error." }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const keysToFetch = [
            "stats:total_events", "stats:total_success", "stats:total_errors",
            "stats:action_chat", "stats:action_maths", "stats:action_slides", "stats:action_research",
            "stats:model_spark", "stats:model_flux", "stats:model_oracle"
        ];

        const pipeline1 = [
            ["MGET", ...keysToFetch],
            ["ZREVRANGE", "users:active", 0, 49],
            ["LRANGE", "global:timeline", 0, 49]
        ];

        let res1;
        try {
            res1 = await fetch(`${UPSTASH_URL}/pipeline`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${UPSTASH_TOKEN}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(pipeline1),
                signal: AbortSignal.timeout(10000)
            });
        } catch {
            return new Response(JSON.stringify({ error: "Telemetry database temporarily unreachable." }), {
                status: 502,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const rawText1 = await res1.text();
        let data1;
        try {
            data1 = JSON.parse(rawText1);
        } catch {
            return new Response(JSON.stringify({ error: "Telemetry database returned an invalid response." }), {
                status: 502,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (!Array.isArray(data1) || data1.error) {
            return new Response(JSON.stringify({ error: "Telemetry database access failed." }), {
                status: 502,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const statsArray = data1[0]?.result || [];
        const recentDeviceIds = data1[1]?.result || [];
        const timelineRaw = data1[2]?.result || [];

        const stats = {};
        keysToFetch.forEach((key, index) => {
            stats[key.replace('stats:', '')] = parseInt(statsArray[index] || 0, 10);
        });

        let users = [];
        if (recentDeviceIds.length > 0) {
            const pipeline2 = recentDeviceIds.map(id => ["HGETALL", `user:${id}`]);
            const res2 = await fetch(`${UPSTASH_URL}/pipeline`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${UPSTASH_TOKEN}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(pipeline2),
                signal: AbortSignal.timeout(10000)
            });
            const data2 = await res2.json().catch(() => []);

            if (Array.isArray(data2)) {
                users = data2.map((d, i) => {
                    const raw = d?.result || [];
                    const profile = { deviceId: recentDeviceIds[i] };
                    for (let j = 0; j < raw.length; j += 2) { profile[raw[j]] = raw[j + 1]; }
                    return profile;
                });
            }
        }

        const timeline = timelineRaw.map(t => {
            try { return JSON.parse(t); }
            catch { return { ts: new Date().toISOString(), action: 'unknown', nickname: 'System', model: 'N/A' }; }
        });

        return new Response(JSON.stringify({ success: true, stats, users, timeline }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch {
        return new Response(JSON.stringify({ error: "Core system error. Please try again." }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
