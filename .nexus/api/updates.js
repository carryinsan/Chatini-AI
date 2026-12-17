/** Public read-only update feed + Android APK OTA manifest (?action=apk_manifest). */
import { isValidExtensionOrigin, verifyExtensionProof } from '../../lib/arix-shield/gateway-guard.js';
export const config = { runtime: 'edge' };

const MAX_UPDATE_BYTES = 120_000;

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, max-age=0',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'vary': 'Origin'
    }
  });
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') return json({ ok: true });
  if (req.method !== 'GET') return json({ ok: false, error: 'Method not allowed.' }, 405);

  const url = new URL(req.url);
  const action = (url.searchParams.get('action') || '').toLowerCase();

  const origin = String(req.headers.get('origin') || '').trim();
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      const isExtProto = parsedOrigin.protocol === 'chrome-extension:' || parsedOrigin.protocol === 'moz-extension:' || parsedOrigin.protocol === 'safari-web-extension:';
      const allowedExtIds = String(process.env.ARIX_ALLOWED_EXTENSION_IDS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
      let isExt = false;
      if (isExtProto) {
        if (allowedExtIds.length > 0) {
          isExt = allowedExtIds.includes(parsedOrigin.hostname.toLowerCase());
        } else {
          // Fail closed when allowlist env var is unset: require strict extension format AND verified Arix extension proof
          isExt = isValidExtensionOrigin(origin) && verifyExtensionProof(req.headers);
        }
      }
      if (!isExt && parsedOrigin.origin !== url.origin) return json({ ok: false, error: 'Origin not allowed.' }, 403);
    } catch {
      return json({ ok: false, error: 'Origin not allowed.' }, 403);
    }
  }

  const env = typeof process !== 'undefined' && process.env ? process.env : {};
  const redisUrl = String(env.UPSTASH_REDIS_REST_URL || env.UPSTASH_URL || '').trim().replace(/\/+$/, '');
  const redisToken = String(env.UPSTASH_REDIS_REST_TOKEN || env.UPSTASH_TOKEN || '').trim();

  // V46.2: Android APK OTA Manifest endpoint for AppUpdateManager.kt
  if (action === 'apk_manifest') {
    let redisManifest = null;
    if (redisUrl && redisToken) {
      try {
        const resp = await fetch(redisUrl, {
          method: 'POST',
          headers: { authorization: `Bearer ${redisToken}`, 'content-type': 'application/json' },
          body: JSON.stringify(['GET', 'app:apk_manifest']),
          signal: AbortSignal.timeout(5000)
        });
        if (resp.ok) {
          const data = await resp.json();
          if (typeof data?.result === 'string') {
            try { redisManifest = JSON.parse(data.result); } catch {}
          } else if (data?.result && typeof data.result === 'object') {
            redisManifest = data.result;
          }
        }
      } catch {}
    }

    const versionCode = Number(redisManifest?.versionCode || env.ARIX_APK_VERSION_CODE || 155);
    const versionName = String(redisManifest?.versionName || env.ARIX_APK_VERSION_NAME || '15.5-V46.2');
    const apkUrl = String(redisManifest?.apkUrl || env.ARIX_APK_URL || '').trim();
    const sha256 = String(redisManifest?.sha256 || env.ARIX_APK_SHA256 || '').trim();
    const changelog = String(
      redisManifest?.changelog ||
      env.ARIX_APK_CHANGELOG ||
      'Arix Klyq v15.5 synced with Arix JARVIS V46.2: Android Keystore-backed ECDSA P-256 PoP v2 (sorted query + canonical body SHA-256), fail-closed key rotation and production durability, device-token mesh privacy, PWM truth/provenance labels, and honest research retrieval vs claim verification.'
    );
    return json({ ok: true, versionCode, versionName, serverVersion: 'V46.2', apkUrl, sha256, changelog });
  }

  if (!redisUrl || !redisToken) return json({ ok: true, update: null, configured: false, serverVersion: 'V46.2' }, 200);

  try {
    const response = await fetch(redisUrl, {
      method: 'POST',
      headers: { authorization: `Bearer ${redisToken}`, 'content-type': 'application/json' },
      body: JSON.stringify(['GET', 'app:system_update']),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return json({ ok: true, update: null, unavailable: true, serverVersion: 'V46.2' }, 200);

    const payload = await response.json();
    if (payload?.error) return json({ ok: true, update: null, unavailable: true, serverVersion: 'V46.2' }, 200);
    let update = payload?.result ?? null;
    if (typeof update === 'string') {
      if (update.length > MAX_UPDATE_BYTES) return json({ ok: false, update: null, error: 'Update payload exceeds the allowed size.' }, 413);
      try { update = JSON.parse(update); }
      catch { update = { id: `legacy-${Date.now()}`, title: 'System Notice', tag: 'Update', html: update, timestamp: Date.now() }; }
    }
    if (update && (typeof update !== 'object' || Array.isArray(update))) update = null;
    if (update && JSON.stringify(update).length > MAX_UPDATE_BYTES) return json({ ok: false, update: null, error: 'Update payload exceeds the allowed size.' }, 413);
    return json({ ok: true, update, serverVersion: 'V46.2' });
  } catch {
    return json({ ok: true, update: null, unavailable: true, serverVersion: 'V46.2' }, 200);
  }
}
