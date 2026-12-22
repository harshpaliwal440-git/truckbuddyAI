'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let browserSupabase: SupabaseClient | null = null;
let loadedUrl = '';

/**
 * Subscribes to real Supabase Realtime updates on marketplace tables when
 * NEXT_PUBLIC_SUPABASE_ANON_KEY is available (never exposes service_role).
 * Always keeps a lightweight polling fallback so all 3 cockpits stay live.
 */
export function useMarketplaceRealtime(
  enabled: boolean,
  onSync: () => void
): { mode: 'realtime' | 'sync' | 'off' } {
  const [mode, setMode] = useState<'realtime' | 'sync' | 'off'>('off');
  const onSyncRef = useRef(onSync);

  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;
    let channel: ReturnType<SupabaseClient['channel']> | null = null;
    let client: SupabaseClient | null = null;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (!cancelled && document.visibilityState === 'visible') {
          onSyncRef.current();
        }
      }, 600);
    };

    let realtimeSubscribed = false;

    const init = async () => {
      try {
        const res = await fetch('/api/realtime/config', { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          let cfg: { enabled?: boolean; url?: string; anonKey?: string } = {};
          try {
            cfg = JSON.parse(text) as typeof cfg;
          } catch {
            cfg = {};
          }
          if (cfg.enabled && cfg.url && cfg.anonKey && !cancelled) {
            if (!browserSupabase || loadedUrl !== cfg.url) {
              browserSupabase = createClient(cfg.url, cfg.anonKey, {
                auth: { persistSession: false, autoRefreshToken: false },
              });
              loadedUrl = cfg.url;
            }
            client = browserSupabase;
            channel = client
              .channel(`truckbuddy-live-${Date.now()}`)
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'shipments' },
                triggerSync
              )
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'assignments' },
                triggerSync
              )
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'notifications' },
                triggerSync
              )
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'return_load_matches' },
                triggerSync
              )
              .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'shipment_status_history' },
                triggerSync
              )
              .subscribe((status) => {
                if (!cancelled) {
                  realtimeSubscribed = status === 'SUBSCRIBED';
                  setMode(realtimeSubscribed ? 'realtime' : 'sync');
                }
              });
            return;
          }
        }
      } catch {
        // Fall through to gentle sync polling
      }
      if (!cancelled) setMode('sync');
    };

    void init();

    // Gentle background sync fallback (avoids tripping proxy rate limits)
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNextPoll = () => {
      const delayMs = realtimeSubscribed ? 120_000 : 30_000;
      pollTimer = setTimeout(() => {
        if (cancelled) return;
        if (document.visibilityState === 'visible') {
          onSyncRef.current();
        }
        scheduleNextPoll();
      }, delayMs);
    };
    scheduleNextPoll();

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      if (debounceTimer) clearTimeout(debounceTimer);
      if (client && channel) {
        void client.removeChannel(channel);
      }
    };
  }, [enabled]);

  return { mode: enabled ? mode : 'off' };
}
