export const config = {
    runtime: 'edge',
};

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;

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
    if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });

    try {
        const payload = await req.json();
        const { deviceId, action, token, query, fileId } = payload || {};

        // Hardcoded Upstash Credentials (env overrides supported)
        const UPSTASH_URL = String(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io").trim().replace(/\/$/, '');
        const UPSTASH_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw").trim();

        if (!deviceId || !action || !SAFE_ID_RE.test(String(deviceId))) {
            return new Response(JSON.stringify({ error: 'Missing or invalid parameters' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const safeDeviceId = String(deviceId);

        // ACTION 1: Save OAuth Token (using safe JSON command array + 24h TTL)
        if (action === 'save_token') {
            if (typeof token !== 'string' || !token.trim() || token.length > 4096) {
                return new Response(JSON.stringify({ error: 'Invalid token' }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['SET', `drive_token:${safeDeviceId}`, token.trim(), 'EX', '86400']);
            return new Response(JSON.stringify({ success: true }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Fetch User's Token from DB safely
        const tokenData = await redisExec(UPSTASH_URL, UPSTASH_TOKEN, ['GET', `drive_token:${safeDeviceId}`]);
        let accessToken = tokenData?.result;
        if (typeof accessToken === 'string' && accessToken.startsWith('"') && accessToken.endsWith('"')) {
            try { accessToken = JSON.parse(accessToken); } catch {}
        }

        if (!accessToken) {
            return new Response(JSON.stringify({ error: 'Not authenticated with Google Drive' }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' }
            });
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

            if (searchData.error) {
                return new Response(JSON.stringify({ error: searchData.error.message || 'Drive search failed' }), {
                    status: 500,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            return new Response(JSON.stringify({ success: true, files: searchData.files }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // ACTION 3: Fetch File Content
        if (action === 'get_file' && fileId) {
            if (!SAFE_ID_RE.test(String(fileId))) {
                return new Response(JSON.stringify({ error: 'Invalid fileId' }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            const safeFileId = encodeURIComponent(String(fileId));
            const driveUrl = `https://www.googleapis.com/drive/v3/files/${safeFileId}?alt=media`;
            const fileRes = await fetch(driveUrl, {
                headers: { 'Authorization': `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(20000)
            });

            if (!fileRes.ok) {
                const exportUrl = `https://www.googleapis.com/drive/v3/files/${safeFileId}/export?mimeType=text/plain`;
                const exportRes = await fetch(exportUrl, {
                    headers: { 'Authorization': `Bearer ${accessToken}` },
                    signal: AbortSignal.timeout(20000)
                });
                if (!exportRes.ok) {
                    return new Response(JSON.stringify({ error: 'Cannot read file content.' }), {
                        status: 400,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
                const text = await exportRes.text();
                return new Response(JSON.stringify({ success: true, content: text.substring(0, 100000) }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            const text = await fileRes.text();
            return new Response(JSON.stringify({ success: true, content: text.substring(0, 100000) }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response(JSON.stringify({ error: 'Invalid action' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (e) {
        return new Response(JSON.stringify({ error: 'Drive request failed.' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
