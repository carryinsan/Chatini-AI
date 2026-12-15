import { verifyAndLimit } from './auth.js';

export const config = { runtime: 'edge' };

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB cap
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 10000;

const BLOCKED_HOSTS = new Set([
    'localhost',
    'localhost.localdomain',
    'metadata.google.internal',
    'metadata',
    'instance-data',
    '0.0.0.0',
    '::1',
    '[::1]',
    '::',
    '[::]'
]);

function isPrivateOrReservedHost(rawHostname) {
    const host = String(rawHostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
    if (!host) return true;
    if (BLOCKED_HOSTS.has(host)) return true;
    if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) return true;

    // Block octal/hex/integer IP obfuscations (e.g., 2130706433, 0x7f000001, 0177.0.0.1)
    if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return true;

    // IPv4 checks
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
        const parts = ipv4.slice(1).map(n => parseInt(n, 10));
        if (parts.some(n => n > 255)) return true;
        // Block leading-zero octal segments (e.g., 0177.0.0.1)
        if (ipv4.slice(1).some(s => s.length > 1 && s.startsWith('0'))) return true;
        const [a, b] = parts;
        if (a === 0 || a === 10 || a === 127) return true;
        if (a === 169 && b === 254) return true;              // Link-local / cloud metadata
        if (a === 172 && b >= 16 && b <= 31) return true;     // RFC1918
        if (a === 192 && b === 168) return true;              // RFC1918
        if (a === 100 && b >= 64 && b <= 127) return true;    // CGNAT / Alibaba metadata
        if (a >= 224) return true;                            // Multicast / reserved
        return false;
    }

    // IPv6 private/link-local/loopback/IPv4-mapped checks
    if (host.includes(':')) {
        if (
            host === '::1' ||
            host === '::' ||
            /^(?:0*:){1,7}0*1$/i.test(host) ||
            /^(?:0*:){1,7}0*$/i.test(host) ||
            /^fe[89abcdef][0-9a-f]:/i.test(host) ||
            /^2002:/i.test(host) ||
            /^0*100:/i.test(host) ||
            host.startsWith('fc') ||
            host.startsWith('fd') ||
            host.startsWith('ff') ||
            (host.startsWith('::ffff:') || /^::[0-9a-f]{1,4}:[0-9a-f]{1,4}$/i.test(host) || host.startsWith('64:ff9b:'))
        ) {
            return true;
        }
    }

    return false;
}

function parseSafeExternalUrl(input) {
    if (typeof input !== 'string' || input.length > 2048) return null;
    try {
        const u = new URL(input.trim());
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
        if (u.username || u.password) return null;
        if (isPrivateOrReservedHost(u.hostname)) return null;
        return u;
    } catch {
        return null;
    }
}

async function safeFetchWithRedirects(startUrl) {
    let current = startUrl;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const res = await fetch(current.toString(), {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ArixBot/1.0' },
            redirect: 'manual',
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
        });
        if (res.status >= 300 && res.status < 400) {
            const loc = res.headers.get('location');
            if (!loc) throw new Error(`HTTP ${res.status}`);
            let nextUrl;
            try {
                nextUrl = parseSafeExternalUrl(new URL(loc, current).toString());
            } catch {
                nextUrl = null;
            }
            if (!nextUrl) throw new Error('Blocked unsafe redirect target.');
            current = nextUrl;
            continue;
        }
        return res;
    }
    throw new Error('Too many redirects.');
}

async function readBoundedText(response, maxBytes) {
    const contentLength = Number(response.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        throw new Error('Remote page exceeds size limit.');
    }
    if (!response.body) return '';
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: false });
    let total = 0;
    let out = '';
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > maxBytes) {
                out += decoder.decode(value.subarray(0, Math.max(0, value.byteLength - (total - maxBytes))), { stream: false });
                break;
            }
            out += decoder.decode(value, { stream: true });
        }
        out += decoder.decode();
    } finally {
        try { reader.cancel(); } catch {}
    }
    return out;
}

export default async function handler(req) {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    try {
        const auth = await verifyAndLimit(req, 'none', 'scrape');
        if (!auth.authorized && !auth.isCreator) {
            return new Response(JSON.stringify({ success: false, error: auth.error || 'Unauthorized' }), {
                status: auth.status || 401,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const { url } = await req.json();
        if (!url) return new Response(JSON.stringify({ success: false, error: 'No URL provided' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' }
        });

        const safeUrl = parseSafeExternalUrl(url);
        if (!safeUrl) {
            return new Response(JSON.stringify({ success: false, error: 'Invalid or blocked URL target.' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const response = await safeFetchWithRedirects(safeUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const html = await readBoundedText(response, MAX_RESPONSE_BYTES);

        // Strip HTML tags and scripts to extract raw knowledge text for the LLM
        const cleanText = html
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .substring(0, 15000); // Cap at 15k chars per link to prevent token overflow

        return new Response(JSON.stringify({ success: true, text: cleanText }), {
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (error) {
        return new Response(JSON.stringify({ success: false, error: 'Scrape request failed.' }), {
            headers: { 'Content-Type': 'application/json' },
            status: 500
        });
    }
}
