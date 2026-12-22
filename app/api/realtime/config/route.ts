import { NextResponse } from 'next/server';

/**
 * Exposes ONLY public browser-safe Supabase Realtime config (never service_role keys).
 * Falls back cleanly to polling when NEXT_PUBLIC_SUPABASE_ANON_KEY is not set.
 */
export async function GET() {
  const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  let url = '';
  try {
    if (rawUrl) {
      const parsed = new URL(rawUrl);
      if (parsed.hostname.endsWith('.supabase.co')) {
        url = parsed.origin;
      }
    }
  } catch {
    url = '';
  }

  return NextResponse.json({
    enabled: Boolean(url && anonKey && !anonKey.startsWith('sb_secret_')),
    url: anonKey ? url : '',
    anonKey: anonKey && !anonKey.startsWith('sb_secret_') ? anonKey : '',
  });
}
