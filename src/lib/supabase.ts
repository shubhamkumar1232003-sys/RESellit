import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let client: SupabaseClient | null = null;

/**
 * Browser-safe Supabase client (uses public anon key only — never service-role key).
 * Configured with persistent sessions, automatic token refresh, and URL session detection.
 * Returns null cleanly when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set yet.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}

/**
 * Checks public Supabase Auth settings to confirm Google OAuth is enabled
 * before redirecting users to Supabase's raw authorize endpoint.
 */
export async function isGoogleOAuthEnabled(): Promise<boolean | null> {
  if (!isSupabaseConfigured) return false;
  try {
    const res = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { external?: Record<string, boolean> };
    return Boolean(data?.external?.google);
  } catch {
    return null;
  }
}

