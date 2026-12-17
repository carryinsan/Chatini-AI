const _crypto = require('crypto');
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) { _crypto.timingSafeEqual(ba, ba); return false; }
  return _crypto.timingSafeEqual(ba, bb);
}
const ADMIN_PASSWORD = String(process.env.ARIX_ADMIN_PASSWORD || "").trim();

// Upstash Redis Database Connection Credentials
const UPSTASH_URL = String(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io").replace(/\/$/, '');
const UPSTASH_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw");
const REDIS_KEY = "arix_app_control_store";

const DEFAULT_FEATURE_CONFIG = {
    // Models
    spark: { visible: true, enabled: true, category: 'model', label: 'Spark Engine' },
    flux: { visible: true, enabled: true, category: 'model', label: 'Flux 1.5' },
    oracle: { visible: true, enabled: true, category: 'model', label: 'Oracle 2.0' },
    sparker: { visible: true, enabled: true, category: 'model', label: 'SPARKer (Offline)' },
    fluxero: { visible: true, enabled: true, category: 'model', label: 'FLiX / Fluxero (Offline)' },

    // Capabilities
    research: { visible: true, enabled: true, category: 'capability', label: 'Research (Deep AI)' },
    slides: { visible: true, enabled: true, category: 'capability', label: 'Slides (Presentation Deck)' },
    math: { visible: true, enabled: true, category: 'capability', label: 'Math (Cartesian Engine)' },
    audio: { visible: true, enabled: true, category: 'capability', label: 'Audio (Podcast Generator)' },
    image: { visible: true, enabled: true, category: 'capability', label: 'Image (Visual Engine)' },
    code: { visible: true, enabled: true, category: 'capability', label: 'Code (Web App Builder)' },
    study: { visible: true, enabled: true, category: 'capability', label: 'Study (Flashcard Deck)' },

    // Tools & Integrations
    attach_pdf: { visible: true, enabled: true, category: 'tool', label: 'Attach PDF / Files' },
    sentinel: { visible: true, enabled: true, category: 'tool', label: '24x7 Sentinel Agent' },
    drive: { visible: true, enabled: true, category: 'tool', label: 'Google Drive Sync' },
    download: { visible: true, enabled: true, category: 'tool', label: 'Download & Export PDF' },
    copy_text: { visible: true, enabled: true, category: 'tool', label: 'Copy Text Action' },
    your_tasks: { visible: true, enabled: true, category: 'tool', label: 'Your Tasks (Arix Pulse)' },
    invite_coop: { visible: true, enabled: true, category: 'tool', label: 'Invite Co-Op Friend' },
    manage_extensions: { visible: true, enabled: true, category: 'tool', label: 'Manage Knowledge Extensions' },
    constellation_map: { visible: true, enabled: true, category: 'tool', label: 'Constellation Brain Map' },
    share_chat: { visible: true, enabled: true, category: 'tool', label: 'Share Chat Link' },
    experimental: { visible: true, enabled: true, category: 'tool', label: 'Experimental Suite' },
    your_projects: { visible: true, enabled: true, category: 'tool', label: 'Your Projects' },

    // Settings
    use_memory: { visible: true, enabled: true, category: 'setting', label: 'Use Memory Toggle' },
    save_data: { visible: true, enabled: true, category: 'setting', label: 'Save Data Toggle' },
    recent_chats: { visible: true, enabled: true, category: 'setting', label: 'Recent Chats History' }
};

async function redisCommand(commandArray) {
    try {
        const response = await fetch(UPSTASH_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${UPSTASH_TOKEN}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(commandArray),
            signal: AbortSignal.timeout(10000)
        });
        const data = await response.json();
        return data.result;
    } catch (err) {
        console.error("Upstash Redis REST Error:", err);
        return null;
    }
}

async function loadStore() {
    try {
        const raw = await redisCommand(["GET", REDIS_KEY]);
        if (raw) {
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return {
                globalDefaults: { ...DEFAULT_FEATURE_CONFIG, ...(parsed.globalDefaults || {}) },
                users: parsed.users || {},
                activityLogs: parsed.activityLogs || []
            };
        }
    } catch (e) {
        console.error("UserTracker: Error parsing Redis store", e.message);
    }
    return {
        globalDefaults: JSON.parse(JSON.stringify(DEFAULT_FEATURE_CONFIG)),
        users: {},
        activityLogs: []
    };
}

async function saveStore(store) {
    try {
        await redisCommand(["SET", REDIS_KEY, JSON.stringify(store)]);
    } catch (e) {
        console.error("UserTracker: Error saving Redis store", e.message);
    }
}

module.exports = async function handler(req, res) {
    // CORS enforced centrally by Arix Shield gateway

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    let body = req.body || {};
    if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (e) {}
    }

    const urlParams = new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams;
    const action = req.query?.action || urlParams.get('action') || body.action || (req.method === 'GET' ? 'get_my_permissions' : 'track');
    const adminAuthHeader = req.headers['x-admin-password'] || body.adminPassword;
    const isAdmin = Boolean(ADMIN_PASSWORD) && safeEqual(String(adminAuthHeader || ''), ADMIN_PASSWORD);

    const store = await loadStore();

    try {
        switch (action) {
            // -----------------------------------------------------------------
            // PUBLIC ENDPOINTS (Used by app.html to fetch permissions & track)
            // -----------------------------------------------------------------

            case 'get_my_permissions':
            case 'get_user_config': {
                const rawDeviceId = String(req.query?.deviceId || urlParams.get('deviceId') || body.deviceId || 'anonymous').replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 80);
                const deviceId = (!rawDeviceId || rawDeviceId === '__proto__' || rawDeviceId === 'constructor' || rawDeviceId === 'prototype') ? 'anonymous' : rawDeviceId;
                const userObj = Object.prototype.hasOwnProperty.call(store.users, deviceId) ? store.users[deviceId] : {};
                const userOverrides = userObj.customOverrides || {};

                // Compute merged permissions (Global Defaults + User Overrides)
                const finalConfig = {};
                const permissionsMap = {};

                Object.keys(store.globalDefaults).forEach(key => {
                    const globalItem = store.globalDefaults[key];
                    const userOverride = userOverrides[key] || {};

                    const visible = userOverride.visible !== undefined ? userOverride.visible : globalItem.visible;
                    const enabled = userOverride.enabled !== undefined ? userOverride.enabled : globalItem.enabled;

                    finalConfig[key] = {
                        visible,
                        enabled,
                        category: globalItem.category,
                        label: globalItem.label
                    };

                    permissionsMap[key] = visible && enabled;
                });

                return res.status(200).json({
                    success: true,
                    deviceId: deviceId,
                    config: finalConfig,
                    permissions: permissionsMap
                });
            }

            case 'track':
            case 'ping': {
                if (req.method !== 'POST') {
                    return res.status(405).json({ success: false, error: 'POST required for tracking.' });
                }
                // Require verified admin, signed device token, or verified Arix session to prevent unauthenticated record overwrite/eviction
                let scopedDeviceId = '';
                if (isAdmin) {
                    const rawAdminDid = String(body.deviceId || 'anonymous').replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 80);
                    scopedDeviceId = (!rawAdminDid || rawAdminDid === '__proto__' || rawAdminDid === 'constructor' || rawAdminDid === 'prototype') ? 'anonymous' : rawAdminDid;
                } else {
                    try {
                        const { resolveAuthenticatedUserId } = await import('../../lib/jarvis/auth-guard.js');
                        const tokAuth = resolveAuthenticatedUserId(req, '', '');
                        if (tokAuth.ok && tokAuth.authenticated) {
                            scopedDeviceId = String(tokAuth.deviceId || tokAuth.userId || '').replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 80);
                        }
                    } catch { /* ignore */ }
                    if (!scopedDeviceId) {
                        try {
                            const toAuthReq = (nodeReq) => {
                                if (nodeReq?.headers && typeof nodeReq.headers.get === 'function') return nodeReq;
                                const headers = new Headers();
                                for (const [k, v] of Object.entries(nodeReq?.headers || {})) {
                                    if (v === undefined || v === null) continue;
                                    if (Array.isArray(v)) {
                                        for (const item of v) headers.append(k, String(item));
                                    } else {
                                        headers.set(k, String(v));
                                    }
                                }
                                const proto = String(headers.get('x-forwarded-proto') || 'https').split(',')[0].trim() || 'https';
                                const host = String(headers.get('x-forwarded-host') || headers.get('host') || 'localhost').split(',')[0].trim() || 'localhost';
                                const rawUrl = String(nodeReq?.url || '/');
                                const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `${proto}://${host}${rawUrl.startsWith('/') ? rawUrl : '/' + rawUrl}`;
                                return { method: nodeReq?.method || 'GET', url, headers };
                            };
                            const { authenticateArixSession } = await import('./otp.js');
                            const sess = await authenticateArixSession(toAuthReq(req));
                            if (sess?.authenticated && (sess.user?.id || sess.user?.uid)) {
                                scopedDeviceId = `u:${String(sess.user.id || sess.user.uid).replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 76)}`;
                            }
                        } catch { /* ignore */ }
                    }
                    if (!scopedDeviceId || scopedDeviceId === '__proto__' || scopedDeviceId === 'constructor' || scopedDeviceId === 'prototype') {
                        return res.status(401).json({ success: false, error: 'Authentication required to record user activity.' });
                    }
                }
                const deviceId = scopedDeviceId;
                const nickname = String(body.nickname || 'Anonymous User').slice(0, 80);
                const deviceInfo = String(body.deviceInfo || 'Unknown Device').slice(0, 120);
                const currentAction = String(body.userAction || 'Active Session').slice(0, 120);

                if (!Object.prototype.hasOwnProperty.call(store.users, deviceId)) {
                    const userKeys = Object.keys(store.users);
                    if (userKeys.length >= 2000) {
                        const oldest = userKeys.sort((a, b) => (store.users[a]?.lastSeen || 0) - (store.users[b]?.lastSeen || 0))[0];
                        if (oldest) delete store.users[oldest];
                    }
                    store.users[deviceId] = {
                        deviceId: deviceId,
                        nickname: nickname,
                        deviceInfo: deviceInfo,
                        firstSeen: Date.now(),
                        lastSeen: Date.now(),
                        customOverrides: {}
                    };
                } else {
                    store.users[deviceId].nickname = nickname || store.users[deviceId].nickname;
                    store.users[deviceId].deviceInfo = deviceInfo || store.users[deviceId].deviceInfo;
                    store.users[deviceId].lastSeen = Date.now();
                }

                store.activityLogs.unshift({
                    deviceId: deviceId,
                    nickname: store.users[deviceId].nickname,
                    action: currentAction,
                    timestamp: Date.now()
                });
                if (store.activityLogs.length > 500) {
                    store.activityLogs = store.activityLogs.slice(0, 500);
                }

                await saveStore(store);
                return res.status(200).json({ success: true, registered: true });
            }

            // -----------------------------------------------------------------
            // ADMIN ENDPOINTS (Protected by the configured server-side admin secret)
            // -----------------------------------------------------------------

            case 'admin_login': {
                if (!isAdmin) {
                    return res.status(401).json({ success: false, error: 'Invalid Admin Password' });
                }
                return res.status(200).json({
                    success: true,
                    message: 'Authenticated successfully',
                    authenticated: true
                });
            }

            case 'admin_get_state': {
                if (!isAdmin) {
                    return res.status(401).json({ success: false, error: 'Unauthorized Access' });
                }
                return res.status(200).json({
                    success: true,
                    globalDefaults: store.globalDefaults,
                    users: store.users,
                    activityLogs: store.activityLogs
                });
            }

            case 'admin_update_global_defaults': {
                if (!isAdmin) {
                    return res.status(401).json({ success: false, error: 'Unauthorized Access' });
                }
                const newDefaults = body.globalDefaults;
                if (!newDefaults || typeof newDefaults !== 'object') {
                    return res.status(400).json({ success: false, error: 'Invalid defaults payload' });
                }

                const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
                Object.keys(newDefaults).forEach(key => {
                    if (BLOCKED_KEYS.has(key) || !Object.hasOwn(store.globalDefaults, key)) return;
                    const entry = newDefaults[key];
                    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
                    store.globalDefaults[key].visible = Boolean(entry.visible);
                    store.globalDefaults[key].enabled = Boolean(entry.enabled);
                });

                await saveStore(store);
                return res.status(200).json({
                    success: true,
                    message: 'Global default feature access updated',
                    globalDefaults: store.globalDefaults
                });
            }

            case 'admin_update_user_permissions': {
                if (!isAdmin) {
                    return res.status(401).json({ success: false, error: 'Unauthorized Access' });
                }
                const { targetDeviceId, customOverrides } = body;
                const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
                if (typeof targetDeviceId !== 'string' || !targetDeviceId || BLOCKED_KEYS.has(targetDeviceId) || !Object.hasOwn(store.users, targetDeviceId)) {
                    return res.status(404).json({ success: false, error: 'User device ID not found' });
                }
                if (customOverrides !== undefined && (typeof customOverrides !== 'object' || customOverrides === null || Array.isArray(customOverrides))) {
                    return res.status(400).json({ success: false, error: 'Invalid customOverrides schema.' });
                }
                const sanitizedOverrides = {};
                if (customOverrides && typeof customOverrides === 'object') {
                    for (const [k, v] of Object.entries(customOverrides)) {
                        if (BLOCKED_KEYS.has(k) || !Object.hasOwn(DEFAULT_FEATURE_CONFIG, k)) continue;
                        if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
                        const cleanEntry = {};
                        if (typeof v.visible === 'boolean') cleanEntry.visible = v.visible;
                        if (typeof v.enabled === 'boolean') cleanEntry.enabled = v.enabled;
                        if (Object.keys(cleanEntry).length > 0) sanitizedOverrides[k] = cleanEntry;
                    }
                }

                store.users[targetDeviceId].customOverrides = sanitizedOverrides;
                await saveStore(store);

                return res.status(200).json({
                    success: true,
                    message: `Permissions updated for user ${targetDeviceId}`,
                    user: store.users[targetDeviceId]
                });
            }

            case 'admin_reset_user_permissions': {
                if (!isAdmin) {
                    return res.status(401).json({ success: false, error: 'Unauthorized Access' });
                }
                const { targetDeviceId } = body;
                if (targetDeviceId && Object.hasOwn(store.users, targetDeviceId)) {
                    store.users[targetDeviceId].customOverrides = {};
                    await saveStore(store);
                }
                return res.status(200).json({ success: true, message: 'User overrides reset to global defaults' });
            }

            default:
                return res.status(400).json({ success: false, error: `Unknown action: ${action}` });
        }
    } catch (err) {
        console.error("UserTracker Handler Exception:", err);
        return res.status(500).json({ success: false, error: 'Internal usertracker error.' });
    }
};
