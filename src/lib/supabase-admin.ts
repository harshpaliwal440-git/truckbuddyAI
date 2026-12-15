import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export class SupabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupabaseConfigError';
  }
}

export function isSupabaseConfigError(err: unknown): err is Error {
  return err instanceof Error && err.name === 'SupabaseConfigError';
}

declare global {
  var _supabaseAdminClient: SupabaseClient | undefined;
  var _supabaseAdminKeySig: string | undefined;
}

function stripQuotes(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = stripQuotes(process.env['SUPABASE_URL']);
  const serviceRoleKey = stripQuotes(process.env['SUPABASE_SERVICE_ROLE_KEY']);

  if (!url || !serviceRoleKey) {
    throw new SupabaseConfigError(
      'Supabase credentials are not configured yet. Please add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in AI Studio Settings → Secrets.'
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new SupabaseConfigError(
      'SUPABASE_URL is not a valid URL. Expected https://<project-id>.supabase.co.'
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new SupabaseConfigError(
      'SUPABASE_URL must use https:// (or http:// for local dev).'
    );
  }

  let effectiveUrl = url.replace(/\/+$/, '');
  if (
    parsed.hostname === 'supabase.com' ||
    parsed.hostname === 'app.supabase.com'
  ) {
    const match = parsed.pathname.match(
      /^\/(?:dashboard\/)?project\/([a-z0-9-]+)(?:\/|$)/i
    );
    if (match && match[1]) {
      effectiveUrl = `https://${match[1]}.supabase.co`;
    } else {
      throw new SupabaseConfigError(
        'SUPABASE_URL must be your API Project URL (https://<project-id>.supabase.co from Project Settings → Data API), not the dashboard URL.'
      );
    }
  } else if (parsed.hostname.endsWith('.supabase.co')) {
    effectiveUrl = parsed.origin;
  } else if (parsed.pathname && parsed.pathname !== '/') {
    throw new SupabaseConfigError(
      'SUPABASE_URL must be your root Project URL (https://<project-id>.supabase.co) without extra path segments.'
    );
  }

  if (serviceRoleKey.startsWith('sb_publishable_')) {
    throw new SupabaseConfigError(
      'SUPABASE_SERVICE_ROLE_KEY is currently a publishable key (sb_publishable_...). Replace it with your Secret key (sb_secret_... or service_role) from Project Settings → API Keys.'
    );
  }

  const jwtParts = serviceRoleKey.split('.');
  if (jwtParts.length === 3 && jwtParts[1]) {
    try {
      const claims = JSON.parse(
        Buffer.from(jwtParts[1], 'base64url').toString('utf8')
      ) as { role?: unknown; ref?: unknown };
      if (claims.role === 'anon' || (claims.role && claims.role !== 'service_role')) {
        throw new SupabaseConfigError(
          `SUPABASE_SERVICE_ROLE_KEY has role "${String(claims.role)}" instead of "service_role". Please replace it with the service_role secret key from Project Settings → API Keys → Legacy API keys (or sb_secret_... under Secret keys).`
        );
      }
      const urlRefMatch = new URL(effectiveUrl).hostname.match(
        /^([a-z0-9-]+)\.supabase\.co$/i
      );
      if (
        typeof claims.ref === 'string' &&
        urlRefMatch &&
        urlRefMatch[1] &&
        claims.ref !== urlRefMatch[1]
      ) {
        throw new SupabaseConfigError(
          'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY belong to different Supabase projects. Please copy both from the same Supabase project.'
        );
      }
    } catch (err) {
      if (isSupabaseConfigError(err)) throw err;
    }
  }

  const sig = `${effectiveUrl}|${serviceRoleKey.length}`;
  if (!global._supabaseAdminClient || global._supabaseAdminKeySig !== sig) {
    global._supabaseAdminClient = createClient(effectiveUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    global._supabaseAdminKeySig = sig;
  }

  return global._supabaseAdminClient;
}
