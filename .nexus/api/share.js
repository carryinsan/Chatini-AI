export const config = {
    runtime: 'edge',
};

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;
const MAX_ARTIFACT_BYTES = 2 * 1024 * 1024; // 2 MB cap

async function redisExec(url, token, commandArray) {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(commandArray),
        signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) throw new Error(`Storage error (${res.status})`);
    return res.json();
}

export default async function handler(req) {
    // Hardcoded Upstash Credentials (env overrides supported)
    const RAW_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io";
    const RAW_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw";

    const UPSTASH_URL = String(RAW_URL).trim().replace(/\/$/, '');
    const UPSTASH_TOKEN = String(RAW_TOKEN).trim();

    // GET METHOD: Fetch a shared artifact
    if (req.method === 'GET') {
        const url = new URL(req.url);
        const id = url.searchParams.get('id');

        if (!id || !SAFE_ID_RE.test(id)) {
            return new Response(JSON.stringify({ error: 'Invalid or missing ID' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        try {
            const data = await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['GET', `shared:${id}`]);
            if (data.result) {
                return new Response(JSON.stringify({ success: true, artifact: data.result }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            return new Response(JSON.stringify({ error: 'Artifact not found' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' }
            });
        } catch {
            return new Response(JSON.stringify({ error: 'Database error' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    }

    // POST METHOD: Save a new shared artifact
    if (req.method === 'POST') {
        try {
            const { id, artifactData } = await req.json();

            if (!id || !SAFE_ID_RE.test(String(id)) || artifactData === undefined || artifactData === null) {
                return new Response(JSON.stringify({ error: 'Invalid or missing payload' }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            const serialized = typeof artifactData === 'string' ? artifactData : JSON.stringify(artifactData);
            if (serialized.length > MAX_ARTIFACT_BYTES) {
                return new Response(JSON.stringify({ error: 'Artifact payload exceeds size limit' }), {
                    status: 413,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            // Store in Upstash, expiring in 30 days (2592000 seconds)
            const data = await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['SET', `shared:${id}`, serialized, 'EX', '2592000']);
            return new Response(JSON.stringify({ success: data.result === 'OK' }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        } catch {
            return new Response(JSON.stringify({ error: 'Database error' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    }

    return new Response('Method Not Allowed', { status: 405 });
}
