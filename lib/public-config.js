/** Browser-safe configuration loader. Never exposes Redis or provider credentials. */
let supabaseConfigPromise;

export function getSupabaseConfig() {
  if (!supabaseConfigPromise) {
    supabaseConfigPromise = fetch('/api/public-config', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    }).then(async response => {
      if (!response.ok) throw new Error(`Public configuration unavailable (${response.status}).`);
      const payload = await response.json();
      if (!payload?.ok || !payload?.configured || !payload?.supabase?.url || !payload?.supabase?.anonKey) {
        throw new Error('A public Supabase anon key is not configured. The service-role key is intentionally not exposed.');
      }
      return Object.freeze({ URL: String(payload.supabase.url), KEY: String(payload.supabase.anonKey) });
    }).catch(error => {
      supabaseConfigPromise = null;
      throw error;
    });
  }
  return supabaseConfigPromise;
}

// Compatibility exports deliberately contain no secret and are not used for client initialisation.
export const SUPABASE_CONFIG = Object.freeze({ URL: '', KEY: '' });
export const UPSTASH_CONFIG = Object.freeze({ URL: '', TOKEN: '' });
export const GeminiKeys = Object.freeze({ getCurrentKey: () => null, rotate: () => null, getPoolSize: () => 0 });
export const GroqKeys = Object.freeze({ getCurrentKey: () => null, rotate: () => null, getPoolSize: () => 0 });
export const TavilyKeys = Object.freeze({ getCurrentKey: () => null, rotate: () => null, getPoolSize: () => 0 });
export function validateConfig() { return false; }
