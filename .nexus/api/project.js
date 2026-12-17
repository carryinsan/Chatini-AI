import { authenticateArixSession } from './otp.js';

export const config = {
    runtime: 'edge',
};

const MAX_SHARE_PAYLOAD_BYTES = 2 * 1024 * 1024; // 2 MB cap

function parseValidTtlDays(raw) {
    if (raw === undefined || raw === null || raw === '' || typeof raw === 'boolean') return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return null;
    return Math.min(365, n);
}

// ============================================================================
// ARIX-AI PROJECT MANAGEMENT ENGINE (V2 BULLETPROOF)
// Handles Workspace Projects, Analytics, Syncing, Forking, and Security
// ============================================================================

const UPSTASH_URL = String(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io").replace(/\/$/, '');
const UPSTASH_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw");

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-project-password, x-arix-device-id'
};

// Cryptographic hashing for password-protected projects
async function hashPassword(password) {
    const msgUint8 = new TextEncoder().encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Helper to interact cleanly with Upstash REST
async function redis(command, ...args) {
    try {
        const res = await fetch(`${UPSTASH_URL}/${command}/${args.map(encodeURIComponent).join('/')}`, {
            headers: { 'Authorization': `Bearer ${UPSTASH_TOKEN}` }
        });
        const data = await res.json();
        return data.result;
    } catch (e) { return null; }
}

// Helper for POST commands with body
function constantTimeEqual(a, b) {
    const sa = String(a || '');
    const sb = String(b || '');
    if (sa.length !== sb.length) return false;
    let diff = 0;
    for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
    return diff === 0;
}

async function redisPost(command, key, value, ...extraArgs) {
    try {
        const serialized = typeof value === 'string' ? value : JSON.stringify(value);
        const res = await fetch(UPSTASH_URL, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${UPSTASH_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify([command, String(key), serialized, ...extraArgs.map(String)])
        });
        const data = await res.json();
        return data.result;
    } catch (e) { return null; }
}


export default async function handler(req) {
    // 0. CORS PREFLIGHT HANDLER
    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    try {
        // ============================================================================
        // 1. GET METHOD: FETCH PROJECT DATA OR ANALYTICS
        // ============================================================================
        if (req.method === 'GET') {
            const url = new URL(req.url);
            const action = url.searchParams.get('action') || 'get';
            const id = url.searchParams.get('id');
            const pwd = url.searchParams.get('pwd') || req.headers.get('x-project-password');

            if (!id) throw new Error("No Project ID provided");

            // --- FETCH PROJECT LOGIC ---
            if (action === 'get') {
                const dataStr = await redis("GET", `project:${id}`);
                if (!dataStr) return new Response(JSON.stringify({ success: false, error: "Project not found or expired" }), { status: 404, headers: CORS_HEADERS });

                const projectData = typeof dataStr === 'string' ? JSON.parse(dataStr) : dataStr;

                // Password Validation
                if (projectData.passwordHash) {
                    if (!pwd) return new Response(JSON.stringify({ success: false, isPasswordProtected: true, error: "Password required." }), { status: 401, headers: CORS_HEADERS });
                    const checkHash = await hashPassword(pwd.trim());
                    if (!constantTimeEqual(checkHash, projectData.passwordHash)) return new Response(JSON.stringify({ success: false, error: "Incorrect password" }), { status: 403, headers: CORS_HEADERS });
                }

                // Async Analytics: Increment View Count
                redis("INCR", `proj_views:${id}`).catch(() => {});

                // Strip hash before returning
                delete projectData.passwordHash;
                delete projectData.ownerId;
                return new Response(JSON.stringify({ success: true, project: projectData }), { status: 200, headers: CORS_HEADERS });
            }

            // --- FETCH ANALYTICS LOGIC ---
            if (action === 'analytics') {
                const views = await redis("GET", `proj_views:${id}`) || 0;
                const clones = await redis("GET", `proj_clones:${id}`) || 0;
                return new Response(JSON.stringify({ success: true, analytics: { views: parseInt(views), clones: parseInt(clones) } }), { status: 200, headers: CORS_HEADERS });
            }

            // --- FETCH ALL PROJECTS FOR A USER ---
            if (action === 'list_user_projects') {
                const callerDev = String(req.headers.get('x-arix-device-id') || '').trim();
                if (!id || !callerDev || callerDev !== id) {
                    return new Response(JSON.stringify({ error: 'Unauthorized: device ID header must match requested user.' }), { status: 403, headers: CORS_HEADERS });
                }
                const userProjects = await redis("SMEMBERS", `user_projects:${id}`) || [];
                return new Response(JSON.stringify({ success: true, projects: userProjects }), { status: 200, headers: CORS_HEADERS });
            }
        }

        // ============================================================================
        // 2. POST METHOD: CREATING, SYNCING, DELETING, OR FORKING
        // ============================================================================
        if (req.method === 'POST') {
            const body = await req.json();
            const { action, project, password, deviceId, ttlDays } = body;
            
            // Adaptive Payload Extraction: Finds the ID no matter how the frontend formats it
            const targetId = body.projectId || body.shareId || (project ? project.id : null);

            if (!action) throw new Error("Missing action parameter");

            // ------------------------------------------------------------------------
            // ACTION: SHARE / CREATE
            // ------------------------------------------------------------------------
            if (action === 'share' || action === 'create') {
                if (!project || typeof project !== 'object') throw new Error("Missing project payload");

                const payloadBytes = new TextEncoder().encode(JSON.stringify(project)).byteLength;
                if (payloadBytes > MAX_SHARE_PAYLOAD_BYTES) {
                    return new Response(JSON.stringify({ success: false, error: "Project payload exceeds maximum size limit (2 MB)." }), { status: 413, headers: CORS_HEADERS });
                }

                // Generate cryptographically random public share ID
                const shareId = 'proj_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
                project.shareId = shareId;
                project.createdAt = Date.now();
                project.ownerId = deviceId || 'anonymous';

                const validTtlDays = parseValidTtlDays(ttlDays);
                project.ttlDays = validTtlDays;

                if (password && password.trim().length > 0) {
                    project.passwordHash = await hashPassword(password.trim());
                }

                // Save to Redis (with optional validated integer expiration)
                let extraArgs = [];
                if (validTtlDays !== null) {
                    extraArgs = ["EX", validTtlDays * 86400];
                }
                
                await redisPost("SET", `project:${shareId}`, project, ...extraArgs);

                // Register ownership for analytics dashboard
                if (deviceId) {
                    await redis("SADD", `user_projects:${deviceId}`, shareId);
                }

                return new Response(JSON.stringify({ success: true, shareId: shareId }), { status: 200, headers: CORS_HEADERS });
            }

            // ------------------------------------------------------------------------
            // ACTION: SYNC / UPDATE (Live Workspace Updates)
            // ------------------------------------------------------------------------
            if (action === 'sync' || action === 'update') {
                if (!targetId || !project) throw new Error("Missing ID or payload for sync");

                const existingStr = await redis("GET", `project:${targetId}`);
                if (!existingStr) throw new Error("Cannot sync: Project not found or expired on server");

                let existing = typeof existingStr === 'string' ? JSON.parse(existingStr) : existingStr;
                const callerOwner = String(deviceId || req.headers.get('x-arix-device-id') || '').trim();
                if (!existing.ownerId || existing.ownerId === 'anonymous' || !callerOwner || !constantTimeEqual(existing.ownerId, callerOwner)) {
                    return new Response(JSON.stringify({ success: false, error: "Forbidden: project owner mismatch" }), { status: 403, headers: CORS_HEADERS });
                }
                
                // Merge changes
                existing.chats = project.chats;
                existing.name = project.name;
                existing.updatedAt = Date.now();

                const persistedTtlDays = parseValidTtlDays(existing.ttlDays);
                let syncArgs = [];
                if (persistedTtlDays !== null) {
                    syncArgs = ["EX", persistedTtlDays * 86400];
                } else if (existing.ttlDays === undefined) {
                    const currentTtl = Number(await redis("TTL", `project:${targetId}`));
                    if (Number.isFinite(currentTtl) && currentTtl > 0) {
                        syncArgs = ["EX", Math.min(365 * 86400, Math.round(currentTtl))];
                    }
                }
                await redisPost("SET", `project:${targetId}`, existing, ...syncArgs);

                return new Response(JSON.stringify({ success: true, shareId: targetId }), { status: 200, headers: CORS_HEADERS });
            }

            // ------------------------------------------------------------------------
            // ACTION: DELETE / REVOKE
            // ------------------------------------------------------------------------
            if (action === 'delete') {
                if (!targetId) throw new Error("Missing Project ID");
                const session = await authenticateArixSession(req).catch(() => null);
                const authedUserId = session?.authenticated && (session?.user?.id || session?.user?.uid)
                    ? String(session.user.id || session.user.uid).trim()
                    : '';
                const headerDeviceId = String(req.headers.get('x-arix-device-id') || '').trim();
                const requestedOwner = String(body.userId || deviceId || headerDeviceId || '').trim();
                const existingStr = await redis("GET", `project:${targetId}`);
                let verifiedOwner = '';

                if (existingStr) {
                    const existing = typeof existingStr === 'string' ? JSON.parse(existingStr) : existingStr;
                    const matchesAuthed = Boolean(authedUserId && existing.ownerId && constantTimeEqual(existing.ownerId, authedUserId));
                    const matchesDevice = Boolean(requestedOwner && existing.ownerId && constantTimeEqual(existing.ownerId, requestedOwner));
                    if (!existing.ownerId || existing.ownerId === 'anonymous' || (!matchesAuthed && !matchesDevice)) {
                        return new Response(JSON.stringify({ success: false, error: "Forbidden: project owner mismatch" }), { status: 403, headers: CORS_HEADERS });
                    }
                    verifiedOwner = existing.ownerId;
                } else {
                    if (!authedUserId || (requestedOwner && !constantTimeEqual(authedUserId, requestedOwner))) {
                        return new Response(JSON.stringify({ success: false, error: "Forbidden: authenticated owner verification required" }), { status: 403, headers: CORS_HEADERS });
                    }
                    verifiedOwner = authedUserId;
                }

                await redis("DEL", `project:${targetId}`);
                await redis("DEL", `proj_views:${targetId}`); // Cleanup analytics
                await redis("DEL", `proj_clones:${targetId}`);
                if (verifiedOwner) await redis("SREM", `user_projects:${verifiedOwner}`, targetId);
                
                return new Response(JSON.stringify({ success: true, message: "Project revoked" }), { status: 200, headers: CORS_HEADERS });
            }

            // ------------------------------------------------------------------------
            // ACTION: TRACK FORK / CLONE
            // ------------------------------------------------------------------------
            if (action === 'track_fork') {
                if (!targetId) throw new Error("Missing Project ID");
                const exists = await redis("GET", `project:${targetId}`);
                if (!exists) return new Response(JSON.stringify({ success: false, error: "Project not found" }), { status: 404, headers: CORS_HEADERS });
                await redis("INCR", `proj_clones:${targetId}`);
                return new Response(JSON.stringify({ success: true }), { status: 200, headers: CORS_HEADERS });
            }

            return new Response(JSON.stringify({ success: false, error: "Invalid action" }), { status: 400, headers: CORS_HEADERS });
        }

    } catch (error) {
        return new Response(JSON.stringify({ success: false, error: error.message }), { status: 500, headers: CORS_HEADERS });
    }

    return new Response('Method Not Allowed', { status: 405, headers: CORS_HEADERS });
}
