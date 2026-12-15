export const config = {
    runtime: 'edge',
};

// ============================================================================
// [ SAAS GATEWAY ] Arix ACCOUNT REGISTRY & ADMIN BRIDGE (HARDENED V3.1)
// ============================================================================

const UPSTASH_URL = String(process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_URL || "https://immortal-eagle-36171.upstash.io").replace(/\/$/, '');
const UPSTASH_TOKEN = String(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.UPSTASH_TOKEN || "AY1LAAIgcDE5MjFiMmNkNGQ4M2M0ODQ2YWNhYjU0YmFmMzlhNjliNw");
const ADMIN_MASTER_SECRET = String(process.env.ARIX_ADMIN_PASSWORD || "").trim();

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

// Legacy hash preserved for backwards-compatible login verification of existing accounts
const legacyHashPwd = (pwd) => {
    if (!pwd) return "ERROR_NO_PWD";
    let hash = 0;
    const str = pwd + "Arix_SECURE_SALT_99";
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return Math.abs(hash).toString(16);
};

// Cryptographic PBKDF2-HMAC-SHA256 salted hash for new registrations
async function secureHashPwd(pwd, saltHex, iterations = 100000) {
    const salt = saltHex || [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(pwd), { name: 'PBKDF2' }, false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: enc.encode(salt), iterations, hash: 'SHA-256' },
        keyMaterial,
        256
    );
    const hex = [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
    return `pbkdf2:${iterations}:${salt}:${hex}`;
}

async function legacySha256HashPwd(pwd, saltHex) {
    const data = new TextEncoder().encode(`${saltHex}:${pwd}:Arix_SECURE_SALT_99`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    return `sha256:${saltHex}:${hex}`;
}

async function verifyPassword(pwd, storedHash) {
    if (typeof pwd !== 'string' || typeof storedHash !== 'string' || !storedHash) return false;
    if (storedHash.startsWith('pbkdf2:')) {
        const parts = storedHash.split(':');
        if (parts.length !== 4) return false;
        const iters = Math.max(10000, Math.min(300000, Number(parts[1]) || 100000));
        const candidate = await secureHashPwd(pwd, parts[2], iters);
        return safeEqual(candidate, storedHash);
    }
    if (storedHash.startsWith('sha256:')) {
        const parts = storedHash.split(':');
        if (parts.length !== 3) return false;
        const candidate = await legacySha256HashPwd(pwd, parts[1]);
        return safeEqual(candidate, storedHash);
    }
    // Transparent legacy verification for pre-v45.4 accounts (migrated to PBKDF2 on successful login)
    if (/^[0-9a-f]{1,8}$/i.test(storedHash)) {
        return safeEqual(legacyHashPwd(pwd), storedHash);
    }
    return false;
}

export default async function handler(req) {
    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 204 });
    }
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    try {
        const body = await req.json().catch(() => ({}));
        const { action, adminSecret } = body || {};

        // --------------------------------------------------------------------
        // ACTION 1: REGISTER NEW Arix ACCOUNT
        // --------------------------------------------------------------------
        if (action === 'register') {
            const { username, password, website, deviceId } = body;

            if (typeof username !== 'string' || username.trim().length < 3 || username.length > 64) {
                return new Response(JSON.stringify({ error: "Username must be 3-64 characters." }), { status: 400, headers: jsonHeaders() });
            }
            if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
                return new Response(JSON.stringify({ error: "Password must be 6-128 characters." }), { status: 400, headers: jsonHeaders() });
            }

            let email = username.toLowerCase().replace(/[^a-z0-9_.@-]/g, '');
            if (!email.includes('@')) email = `${email}@arix.ai`;
            const legacyEmail = email.endsWith('@arix.ai') ? `${email.slice(0, -8)}@Arix.ai` : null;

            const checkData = (await executeUpstashCommand(["GET", `account:${email}`])) ||
                (legacyEmail ? await executeUpstashCommand(["GET", `account:${legacyEmail}`]) : null);
            if (checkData) {
                return new Response(JSON.stringify({ error: "That @Arix.ai account already exists. Please sign in." }), { status: 409, headers: jsonHeaders() });
            }

            const uniqueUUID = crypto.randomUUID().replace(/-/g, '');
            const newApiKey = `Arix-${uniqueUUID}`;

            const keyConfig = {
                email: email,
                website: String(website || "None Provided").slice(0, 200),
                device_id: String(deviceId || "Unknown").slice(0, 128),
                created_at: Date.now(),
                status: 'active',
                limits: {
                    models: { spark: 100, flux: 20, oracle: 5 },
                    features: { chat: 100, research: 1, slides: 3, maths: 10, app: 10, image: 5 }
                }
            };

            const accountConfig = {
                email: email,
                password_hash: await secureHashPwd(password),
                api_key: newApiKey
            };

            const multiExec = [
                ["SET", `account:${email}`, JSON.stringify(accountConfig)],
                ["SET", `apikey:${newApiKey}`, JSON.stringify(keyConfig)],
                ["SADD", "admin:all_keys", newApiKey],
                ["INCR", "stats:total_devices"]
            ];

            const saveRes = await executeUpstashPipeline(multiExec);
            if (!saveRes) throw new Error("Database save pipeline failed.");

            return new Response(JSON.stringify({
                success: true, message: "Account registered successfully!", apiKey: newApiKey, config: keyConfig
            }), { status: 200, headers: jsonHeaders() });
        }

        // --------------------------------------------------------------------
        // ACTION 2: LOGIN TO Arix ACCOUNT
        // --------------------------------------------------------------------
        if (action === 'login') {
            const { username, password } = body;
            if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
                return new Response(JSON.stringify({ error: "Credentials missing." }), { status: 400, headers: jsonHeaders() });
            }

            let email = username.toLowerCase().replace(/[^a-z0-9_.@-]/g, '');
            if (!email.includes('@')) email = `${email}@arix.ai`;
            const legacyEmail = email.endsWith('@arix.ai') ? `${email.slice(0, -8)}@Arix.ai` : null;

            let accountKey = `account:${email}`;
            let accDataRaw = await executeUpstashCommand(["GET", accountKey]);
            if (!accDataRaw && legacyEmail) {
                const legacyRaw = await executeUpstashCommand(["GET", `account:${legacyEmail}`]);
                if (legacyRaw) {
                    accDataRaw = legacyRaw;
                    accountKey = `account:${legacyEmail}`;
                }
            }
            if (!accDataRaw) {
                return new Response(JSON.stringify({ error: "Invalid credentials." }), { status: 401, headers: jsonHeaders() });
            }

            let acc;
            try { acc = typeof accDataRaw === 'string' ? JSON.parse(accDataRaw) : accDataRaw; }
            catch { return new Response(JSON.stringify({ error: "Account data corrupted." }), { status: 500, headers: jsonHeaders() }); }

            const validPwd = await verifyPassword(password, acc.password_hash);
            if (!validPwd) {
                return new Response(JSON.stringify({ error: "Invalid credentials." }), { status: 401, headers: jsonHeaders() });
            }
            // Check blocked status BEFORE migrating legacy @Arix.ai keys or hashes
            if (acc.status === 'blocked') {
                return new Response(JSON.stringify({ error: "Account has been suspended." }), { status: 403, headers: jsonHeaders() });
            }

            const keyDataRaw = await executeUpstashCommand(["GET", `apikey:${acc.api_key}`]);
            if (!keyDataRaw) return new Response(JSON.stringify({ error: "API Key missing from registry." }), { status: 500, headers: jsonHeaders() });

            let keyConfig = typeof keyDataRaw === 'string' ? JSON.parse(keyDataRaw) : keyDataRaw;
            if (keyConfig?.status === 'blocked') {
                return new Response(JSON.stringify({ error: "Account has been suspended." }), { status: 403, headers: jsonHeaders() });
            }

            if (!String(acc.password_hash || '').startsWith('pbkdf2:') || accountKey !== `account:${email}`) {
                acc.email = email;
                acc.password_hash = await secureHashPwd(password);
                const migrated = await executeUpstashCommand(["SET", `account:${email}`, JSON.stringify(acc)]).catch(() => null);
                if (migrated !== null && accountKey !== `account:${email}`) {
                    await executeUpstashCommand(["DEL", accountKey]).catch(() => {});
                }
            }

            return new Response(JSON.stringify({
                success: true, message: "Logged in successfully!", apiKey: acc.api_key, config: keyConfig
            }), { status: 200, headers: jsonHeaders() });
        }

        // --------------------------------------------------------------------
        // ACTION 3: ADMIN - FETCH FULL DASHBOARD DATA
        // --------------------------------------------------------------------
        if (action === 'admin_stats') {
            if (!ADMIN_MASTER_SECRET || !safeEqual(adminSecret, ADMIN_MASTER_SECRET)) {
                return new Response(JSON.stringify({ error: "Access Denied." }), { status: 401, headers: jsonHeaders() });
            }

            const statExec = [
                ["GET", "stats:total_requests"], ["GET", "stats:total_success"], ["GET", "stats:total_errors"], ["GET", "stats:total_devices"],
                ["GET", "stats:errors:missing_key"], ["GET", "stats:errors:invalid_key"], ["GET", "stats:errors:rate_limit_model"], ["GET", "stats:errors:rate_limit_feature"]
            ];
            const statsData = await executeUpstashPipeline(statExec);
            if (!statsData) throw new Error("Failed to fetch global stats.");

            const allKeys = await executeUpstashCommand(["SMEMBERS", "admin:all_keys"]) || [];

            const userExec = [];
            for (let i = 0; i < allKeys.length; i++) {
                userExec.push(["GET", `apikey:${allKeys[i]}`]);
                userExec.push(["SCARD", `dev_users:${allKeys[i]}`]);
            }

            let activeUsers = [];
            if (userExec.length > 0) {
                const userData = await executeUpstashPipeline(userExec);
                if (userData) {
                    for (let i = 0; i < allKeys.length; i++) {
                        const configRaw = userData[i * 2]?.result;
                        const endUsersCount = userData[(i * 2) + 1]?.result;

                        if (configRaw) {
                            let cfg;
                            try { cfg = typeof configRaw === 'string' ? JSON.parse(configRaw) : configRaw; } catch { continue; }

                            activeUsers.push({
                                apiKey: allKeys[i],
                                email: cfg.email || "Unknown",
                                website: cfg.website || "None",
                                status: cfg.status || "active",
                                limits: cfg.limits || {},
                                endUsersVisitingApp: parseInt(endUsersCount || "0", 10)
                            });
                        }
                    }
                }
            }

            return new Response(JSON.stringify({
                success: true,
                analytics: {
                    totalRequests: parseInt(statsData[0]?.result || "0", 10),
                    totalSuccess: parseInt(statsData[1]?.result || "0", 10),
                    totalErrors: parseInt(statsData[2]?.result || "0", 10),
                    totalDevices: parseInt(statsData[3]?.result || "0", 10),
                    errorAuth: parseInt(statsData[4]?.result || "0", 10) + parseInt(statsData[5]?.result || "0", 10),
                    errorModelQuota: parseInt(statsData[6]?.result || "0", 10),
                    errorFeatureQuota: parseInt(statsData[7]?.result || "0", 10)
                },
                users: activeUsers
            }), { status: 200, headers: jsonHeaders() });
        }

        // --------------------------------------------------------------------
        // ACTION 4: ADMIN - MODIFY USER LIMITS OR BLOCK
        // --------------------------------------------------------------------
        if (action === 'admin_modify') {
            if (!ADMIN_MASTER_SECRET || !safeEqual(adminSecret, ADMIN_MASTER_SECRET)) {
                return new Response(JSON.stringify({ error: "Access Denied." }), { status: 401, headers: jsonHeaders() });
            }

            const { targetKey, newStatus, newLimits } = body;
            if (!targetKey || typeof targetKey !== 'string') {
                return new Response(JSON.stringify({ error: "targetKey required." }), { status: 400, headers: jsonHeaders() });
            }

            const keyDataRaw = await executeUpstashCommand(["GET", `apikey:${targetKey}`]);
            if (!keyDataRaw) return new Response(JSON.stringify({ error: "Key not found in database." }), { status: 404, headers: jsonHeaders() });

            let keyConfig;
            try { keyConfig = typeof keyDataRaw === 'string' ? JSON.parse(keyDataRaw) : keyDataRaw; }
            catch { return new Response(JSON.stringify({ error: "Data corrupted." }), { status: 500, headers: jsonHeaders() }); }

            if (newStatus === 'active' || newStatus === 'blocked') keyConfig.status = newStatus;
            if (newLimits && typeof newLimits === 'object') keyConfig.limits = newLimits;

            await executeUpstashCommand(["SET", `apikey:${targetKey}`, JSON.stringify(keyConfig)]);

            return new Response(JSON.stringify({ success: true, message: "Account updated.", newConfig: keyConfig }), { status: 200, headers: jsonHeaders() });
        }

        return new Response(JSON.stringify({ error: "Invalid execution action." }), { status: 400, headers: jsonHeaders() });

    } catch {
        return new Response(JSON.stringify({ error: "Key management service error." }), { status: 500, headers: jsonHeaders() });
    }
}

function jsonHeaders() {
    return { 'Content-Type': 'application/json; charset=utf-8' };
}

async function executeUpstashCommand(commandArray) {
    try {
        const res = await fetch(UPSTASH_URL, {
            method: 'POST',
            headers: { "Authorization": `Bearer ${UPSTASH_TOKEN}`, "Content-Type": "application/json" },
            body: JSON.stringify(commandArray),
            signal: AbortSignal.timeout(10000)
        });
        if (!res.ok) return null;
        const data = await res.json();
        return data.result;
    } catch {
        return null;
    }
}

async function executeUpstashPipeline(pipelineArray) {
    try {
        const res = await fetch(`${UPSTASH_URL}/pipeline`, {
            method: 'POST',
            headers: { "Authorization": `Bearer ${UPSTASH_TOKEN}`, "Content-Type": "application/json" },
            body: JSON.stringify(pipelineArray),
            signal: AbortSignal.timeout(10000)
        });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    }
}
