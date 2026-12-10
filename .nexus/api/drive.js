import { authenticateArixSession } from './otp.js';

export const config = {
    runtime: 'edge',
};

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;

function jsonRes(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
        }
    });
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
    if (req.method !== 'POST') return jsonRes({ error: 'Method Not Allowed' }, 405);

    try {
        // Strict account-level ownership boundary: Drive tokens are bound ONLY to server-verified user.id
        const auth = await authenticateArixSession(req);
        if (!auth?.authenticated || !auth.user?.id) {
            return jsonRes({
                error: 'Sign in to your ArixAI account to connect or access Google Drive.'
            }, 401);
        }

        const ownerKey = `drive_token:user:${auth.user.id}`;
        const payload = await req.json();
        const { deviceId, action, token, query, fileId } = payload || {};

        // Hardcoded Upstash Credentials (env overrides supported)
        const UPSTASH_URL = String(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io").trim().replace(/\/$/, '');
        const UPSTASH_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw").trim();

        if (!action || typeof action !== 'string') {
            return jsonRes({ error: 'Missing or invalid action' }, 400);
        }

        // Optional audit deviceId (never used as ownership boundary)
        const auditDeviceId = (deviceId && SAFE_ID_RE.test(String(deviceId))) ? String(deviceId) : 'web';

        // ACTION 0: Disconnect / Revoke stored Drive token for this account
        if (action === 'disconnect') {
            await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['DEL', ownerKey]);
            return jsonRes({ success: true, disconnected: true }, 200);
        }

        // ACTION 1: Save OAuth Token bound to authenticated account (24h TTL)
        if (action === 'save_token') {
            if (typeof token !== 'string' || !token.trim() || token.length > 4096) {
                return jsonRes({ error: 'Invalid Google Drive OAuth token' }, 400);
            }
            const record = JSON.stringify({
                token: token.trim(),
                ownerId: auth.user.id,
                deviceId: auditDeviceId,
                savedAt: Date.now()
            });
            await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['SET', ownerKey, record, 'EX', '86400']);
            return jsonRes({ success: true }, 200);
        }

        // Fetch User's Account-Bound Token from DB safely
        const tokenData = await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['GET', ownerKey]);
        let accessToken = null;
        if (typeof tokenData?.result === 'string' && tokenData.result) {
            try {
                const parsed = JSON.parse(tokenData.result);
                if (parsed && parsed.ownerId === auth.user.id && typeof parsed.token === 'string') {
                    accessToken = parsed.token;
                }
            } catch {
                accessToken = null;
            }
        }

        if (!accessToken) {
            return jsonRes({ error: 'Not authenticated with Google Drive for this account' }, 401);
        }

        // ACTION 2: Native File Search (Costs 0 AI Tokens)
        if (action === 'search') {
            const safeQuery = String(query || '').slice(0, 200).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const qParam = encodeURIComponent(`name contains '${safeQuery}' and trashed = false`);
            const driveUrl = `https://www.googleapis.com/drive/v3/files?q=${qParam}&fields=files(id,name,mimeType)&pageSize=10`;
            const searchRes = await fetch(driveUrl, {
                headers: { 'Authorization': `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(15000)
            });
            const searchData = await searchRes.json();

            if (!searchRes.ok || searchData.error) {
                return jsonRes({ error: searchData.error?.message || 'Drive search failed' }, searchRes.status === 401 ? 401 : 500);
            }
            return jsonRes({ success: true, files: Array.isArray(searchData.files) ? searchData.files : [] }, 200);
        }

        // ACTION 3: Fetch File Content
        if (action === 'read') {
            if (!fileId || !SAFE_ID_RE.test(String(fileId))) {
                return jsonRes({ error: 'Invalid fileId' }, 400);
            }
            const safeFileId = encodeURIComponent(String(fileId));
            const metaRes = await fetch(`https://www.googleapis.com/drive/v3/files/${safeFileId}?fields=id,name,mimeType`, {
                headers: { 'Authorization': `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(15000)
            });
            if (!metaRes.ok) return jsonRes({ error: 'Unable to read Drive file metadata' }, metaRes.status);
            const meta = await metaRes.json();

            let fetchUrl = `https://www.googleapis.com/drive/v3/files/${safeFileId}?alt=media`;
            if (meta.mimeType === 'application/vnd.google-apps.document') {
                fetchUrl = `https://www.googleapis.com/drive/v3/files/${safeFileId}/export?mimeType=text/plain`;
            } else if (meta.mimeType === 'application/vnd.google-apps.spreadsheet') {
                fetchUrl = `https://www.googleapis.com/drive/v3/files/${safeFileId}/export?mimeType=text/csv`;
            }

            const fileRes = await fetch(fetchUrl, {
                headers: { 'Authorization': `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(20000)
            });
            if (!fileRes.ok) return jsonRes({ error: 'Unable to download Drive file content' }, fileRes.status);
            const content = (await fileRes.text()).slice(0, 150000);
            return jsonRes({ success: true, name: meta.name, content }, 200);
        }

        return jsonRes({ error: 'Unknown Drive action' }, 400);
    } catch (e) {
        return jsonRes({ error: 'Google Drive request failed' }, 500);
    }
}
