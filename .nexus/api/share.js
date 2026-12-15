import { authenticateArixSession } from './otp.js';

export const config = {
    runtime: 'edge',
};

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{12,128}$/;
const MAX_ARTIFACT_BYTES = 2 * 1024 * 1024; // 2 MB cap
const SHARE_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

function jsonRes(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
        }
    });
}

function generateSecureToken(bytes = 24) {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str)));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const ba = new TextEncoder().encode(a);
    const bb = new TextEncoder().encode(b);
    const len = Math.max(ba.length, bb.length);
    let diff = ba.length ^ bb.length;
    for (let i = 0; i < len; i++) diff |= (ba[i] || 0) ^ (bb[i] || 0);
    return diff === 0;
}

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
    const RAW_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io";
    const RAW_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw";

    const UPSTASH_URL = String(RAW_URL).trim().replace(/\/$/, '');
    const UPSTASH_TOKEN = String(RAW_TOKEN).trim();

    // GET METHOD: Public retrieval of a published shared artifact
    if (req.method === 'GET') {
        const url = new URL(req.url);
        const id = url.searchParams.get('id');

        if (!id || !/^[a-zA-Z0-9_-]{6,128}$/.test(id)) {
            return jsonRes({ error: 'Invalid or missing ID' }, 400);
        }

        try {
            const data = await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['GET', `shared:${id}`]);
            if (data.result) {
                // Support both wrapped v6 envelope and legacy raw string
                let artifact = data.result;
                try {
                    const parsed = JSON.parse(data.result);
                    if (parsed && parsed.__arix_share_v2 && typeof parsed.artifact === 'string') {
                        artifact = parsed.artifact;
                    }
                } catch {}
                return jsonRes({ success: true, artifact }, 200);
            }
            return jsonRes({ error: 'Artifact not found or revoked' }, 404);
        } catch {
            return jsonRes({ error: 'Database error' }, 500);
        }
    }

    // POST METHOD: Create-only (NX) publish with cryptographic ID, owner binding & revocation token
    if (req.method === 'POST') {
        try {
            const body = await req.json();
            const { artifactData } = body || {};

            if (artifactData === undefined || artifactData === null) {
                return jsonRes({ error: 'Missing artifact payload' }, 400);
            }

            const serialized = typeof artifactData === 'string' ? artifactData : JSON.stringify(artifactData);
            if (new TextEncoder().encode(serialized).length > MAX_ARTIFACT_BYTES) {
                return jsonRes({ error: 'Artifact payload exceeds 2 MB size limit' }, 413);
            }

            // Always prefer server-generated cryptographic ID (accept caller ID only if high-entropy >= 16 chars)
            const requestedId = typeof body?.id === 'string' && SAFE_ID_RE.test(body.id) && body.id.length >= 16
                ? body.id
                : `sh_${generateSecureToken(16)}`;

            let ownerUserId = null;
            try {
                const auth = await authenticateArixSession(req);
                if (auth?.authenticated && auth.user?.id) ownerUserId = String(auth.user.id);
            } catch {}

            const revokeToken = generateSecureToken(24);
            const revokeTokenHash = await sha256Hex(revokeToken);

            const envelope = JSON.stringify({
                __arix_share_v2: true,
                artifact: serialized,
                ownerUserId,
                revokeTokenHash,
                createdAt: Date.now()
            });

            // Create-only NX write prevents overwriting any existing shared artifact
            const data = await redisExec(UPSTASH_URL, UPSTASH_TOKEN, [
                'SET', `shared:${requestedId}`, envelope, 'EX', String(SHARE_TTL_SECONDS), 'NX'
            ]);

            if (data.result !== 'OK') {
                return jsonRes({ error: 'A shared artifact with this ID already exists.' }, 409);
            }

            return jsonRes({
                success: true,
                id: requestedId,
                revokeToken,
                expiresInSeconds: SHARE_TTL_SECONDS
            }, 201);
        } catch {
            return jsonRes({ error: 'Database error' }, 500);
        }
    }

    // DELETE METHOD: Owner-bound or revoke-token revocation of a shared artifact
    if (req.method === 'DELETE') {
        try {
            const url = new URL(req.url);
            let id = url.searchParams.get('id');
            let revokeToken = req.headers.get('x-share-revoke-token') || '';

            if (!id || !revokeToken) {
                try {
                    const body = await req.json();
                    if (!id && body?.id) id = String(body.id);
                    if (!revokeToken && body?.revokeToken) revokeToken = String(body.revokeToken);
                } catch {}
            }

            if (!id || !/^[a-zA-Z0-9_-]{6,128}$/.test(id)) {
                return jsonRes({ error: 'Invalid or missing share ID' }, 400);
            }

            const existing = await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['GET', `shared:${id}`]);
            if (!existing?.result) {
                return jsonRes({ error: 'Artifact not found' }, 404);
            }

            let meta = null;
            try {
                const parsed = JSON.parse(existing.result);
                if (parsed && parsed.__arix_share_v2) meta = parsed;
            } catch {}

            let authorized = false;
            if (meta?.ownerUserId) {
                try {
                    const auth = await authenticateArixSession(req);
                    if (auth?.authenticated && String(auth.user?.id) === String(meta.ownerUserId)) {
                        authorized = true;
                    }
                } catch {}
            }
            if (!authorized && meta?.revokeTokenHash && revokeToken) {
                const providedHash = await sha256Hex(revokeToken);
                if (constantTimeEqual(providedHash, meta.revokeTokenHash)) {
                    authorized = true;
                }
            }
            if (!authorized && !meta) {
                const adminSecret = String(process.env.ARIX_ADMIN_PASSWORD || '').trim();
                const providedAdmin = String(req.headers.get('x-admin-password') || '').trim();
                if (adminSecret && providedAdmin && constantTimeEqual(providedAdmin, adminSecret)) {
                    authorized = true;
                }
            }

            if (!authorized) {
                return jsonRes({ error: 'Forbidden: valid owner session or revoke token required.' }, 403);
            }

            await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['DEL', `shared:${id}`]);
            return jsonRes({ success: true, revoked: true, id }, 200);
        } catch {
            return jsonRes({ error: 'Revocation failed' }, 500);
        }
    }

    return jsonRes({ error: 'Method Not Allowed' }, 405);
}
