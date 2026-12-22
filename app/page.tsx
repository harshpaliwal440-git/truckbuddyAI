'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Truck,
  Package,
  PackagePlus,
  Sparkles,
  Bell,
  User,
  Home,
  ArrowLeft,
  Lock,
  KeyRound,
  ShieldCheck,
  Award,
  Globe,
  Leaf,
  CheckCircle2,
  Radio,
} from 'lucide-react';
import { useLanguage, type Language } from '@/lib/i18n';
import LanguageSelectionModal from '@/components/LanguageSelectionModal';
import {
  subscribeUnifiedAuth,
  authFetch,
  logOut,
} from '@/src/lib/firebase.ts';
import AuthOnboardingFlow, {
  type UserSessionBundle,
  type AppRole,
} from '@/components/AuthOnboardingFlow';
import {
  ShipperMarketplaceView,
  TransporterMarketplaceView,
  DriverMarketplaceView,
  type MarketplaceTab,
} from '@/components/MarketplaceCockpits';
import { useMarketplaceRealtime } from '@/lib/realtime-client.ts';
import type {
  MarketplaceDriver,
  MarketplaceNotification,
  MarketplaceShipment,
  MarketplaceTruck,
  ReturnLoadMatchRecord,
  SustainabilitySummary,
} from '@/lib/marketplace-types.ts';

const TAB_TITLES: Record<AppRole, Record<MarketplaceTab, string>> = {
  shipper: {
    HOME: 'Shipper Cockpit',
    CREATE: 'Create Shipment',
    LIST: 'My Shipments',
    RETURN_LOADS: 'Return Loads',
    FLEET: 'Fleet',
    ALERTS: 'Notifications',
    IMPACT: 'Sustainability',
    PROFILE: 'Shipper Profile',
  },
  transporter: {
    HOME: 'Transporter Cockpit',
    CREATE: 'Marketplace',
    LIST: 'Loads & Trips',
    RETURN_LOADS: 'AI Return Loads',
    FLEET: 'Trucks & Drivers',
    ALERTS: 'Priority Alerts',
    IMPACT: 'Sustainability',
    PROFILE: 'Transporter Profile',
  },
  driver: {
    HOME: 'Driver Cockpit',
    CREATE: 'Assigned Jobs',
    LIST: 'Trip History',
    RETURN_LOADS: 'Backhaul',
    FLEET: 'Vehicle',
    ALERTS: 'Job Alerts',
    IMPACT: 'Sustainability',
    PROFILE: 'Driver Profile',
  },
};

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export default function TruckBuddyMobilePlatform() {
  const router = useRouter();
  const { language, setLanguage, hasSelectedInitialLanguage } = useLanguage();
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);

  // Auth & Supabase User Session State
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionData, setSessionData] = useState<UserSessionBundle | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  // Active Cockpit Tab
  const [activeTab, setActiveTab] = useState<MarketplaceTab>('HOME');

  // Real Supabase Marketplace State (NO pre-generated or hardcoded bookings)
  const [shipments, setShipments] = useState<MarketplaceShipment[]>([]);
  const [trucks, setTrucks] = useState<MarketplaceTruck[]>([]);
  const [drivers, setDrivers] = useState<MarketplaceDriver[]>([]);
  const [returnMatches, setReturnMatches] = useState<ReturnLoadMatchRecord[]>([]);
  const [notifications, setNotifications] = useState<MarketplaceNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [sustainability, setSustainability] = useState<SustainabilitySummary | null>(null);
  const [schemaError, setSchemaError] = useState<string | null>(null);

  // Toast Banner & Staff Gate Modal
  const [toastBanner, setToastBanner] = useState<{
    title: string;
    detail: string;
  } | null>(null);
  const [isStaffGateOpen, setIsStaffGateOpen] = useState(false);
  const [staffKeyInput, setStaffKeyInput] = useState('');
  const [staffGateError, setStaffGateError] = useState<string | null>(null);
  const [logoTapCount, setLogoTapCount] = useState(0);

  const role: AppRole | null = sessionData?.user?.role ?? null;
  const readyForCockpit = Boolean(
    !authLoading &&
      isSignedIn &&
      sessionData &&
      sessionData.user.role &&
      sessionData.user.onboardingCompleted &&
      !isEditingProfile
  );

  const notifyToast = useCallback((title: string, detail: string) => {
    setToastBanner({ title, detail });
  }, []);

  const applySessionBundle = useCallback(
    (bundle: UserSessionBundle) => {
      setSessionData(bundle);
      if (
        bundle.user.preferredLanguage === 'en' ||
        bundle.user.preferredLanguage === 'hi'
      ) {
        setLanguage(bundle.user.preferredLanguage);
      }
    },
    [setLanguage]
  );

  const refreshInFlightRef = useRef(false);
  const rateLimitUntilRef = useRef(0);

  const refreshMarketplaceData = useCallback(async () => {
    if (!role || !sessionData?.user?.onboardingCompleted) return;
    if (refreshInFlightRef.current) return;
    if (Date.now() < rateLimitUntilRef.current) return;

    refreshInFlightRef.current = true;
    try {
      const reqs: Array<Promise<Response>> = [
        authFetch('/api/shipments'),
        authFetch('/api/notifications'),
        authFetch('/api/sustainability'),
      ];
      if (role === 'transporter') {
        reqs.push(
          authFetch('/api/fleet/trucks'),
          authFetch('/api/fleet/drivers'),
          authFetch('/api/return-loads')
        );
      }

      const responses = await Promise.all(reqs);
      const [shipRes, notifRes, sustRes, truckRes, drvRes, rlmRes] = responses;

      if (responses.some((r) => r.status === 429)) {
        // Back off for 45s when the platform proxy rate-limits requests
        rateLimitUntilRef.current = Date.now() + 45_000;
        return;
      }

      if (shipRes.status === 401) {
        await logOut();
        return;
      }

      let foundSchemaErr: string | null = null;
      const shipJson = await parseJsonSafe<{
        shipments?: MarketplaceShipment[];
        error?: string;
        code?: string;
      }>(shipRes);
      if (shipRes.ok && shipJson) {
        setShipments(shipJson.shipments ?? []);
      } else if (shipRes.status === 503 && shipJson?.error) {
        foundSchemaErr = shipJson.error;
      }

      const notifJson = await parseJsonSafe<{
        notifications?: MarketplaceNotification[];
        unreadCount?: number;
      }>(notifRes);
      if (notifRes.ok && notifJson) {
        setNotifications(notifJson.notifications ?? []);
        setUnreadCount(notifJson.unreadCount ?? 0);
      }

      const sustJson = await parseJsonSafe<{
        sustainability?: SustainabilitySummary;
      }>(sustRes);
      if (sustRes.ok && sustJson?.sustainability) {
        setSustainability(sustJson.sustainability);
      }

      if (role === 'transporter' && truckRes && drvRes && rlmRes) {
        const tJson = await parseJsonSafe<{ trucks?: MarketplaceTruck[] }>(truckRes);
        if (truckRes.ok && tJson) setTrucks(tJson.trucks ?? []);

        const dJson = await parseJsonSafe<{ drivers?: MarketplaceDriver[] }>(drvRes);
        if (drvRes.ok && dJson) setDrivers(dJson.drivers ?? []);

        const rJson = await parseJsonSafe<{
          matches?: ReturnLoadMatchRecord[];
        }>(rlmRes);
        if (rlmRes.ok && rJson) setReturnMatches(rJson.matches ?? []);
      }

      setSchemaError(foundSchemaErr);
    } catch {
      // Transient network hiccup — next scheduled sync will retry quietly
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [role, sessionData?.user?.onboardingCompleted]);

  // Real-time Supabase subscriptions (with automatic polling fallback)
  const { mode: realtimeMode } = useMarketplaceRealtime(
    readyForCockpit,
    () => {
      void refreshMarketplaceData();
    }
  );

  // Initial fetch once user enters cockpit
  useEffect(() => {
    if (!readyForCockpit) return;
    const t = setTimeout(() => {
      void refreshMarketplaceData();
    }, 0);
    return () => clearTimeout(t);
  }, [readyForCockpit, refreshMarketplaceData]);

  // Unified Authentication listener (Mobile/Email Supabase auth + Google Sign-In)
  useEffect(() => {
    const unsub = subscribeUnifiedAuth(
      async ({ firebaseUser, hasCustomSession, customSession }) => {
        setSessionError(null);

        if (hasCustomSession) {
          setIsSignedIn(true);
          if (customSession) {
            applySessionBundle(customSession as UserSessionBundle);
            setActiveTab('HOME');
            setAuthLoading(false);
            return;
          }
          setAuthLoading(true);
          try {
            const res = await authFetch('/api/user/me');
            const data = await res.json();
            if (res.status === 401) {
              await logOut();
              return;
            }
            if (!res.ok) throw new Error(data.error || 'Unable to load profile.');
            applySessionBundle(data as UserSessionBundle);
            setActiveTab('HOME');
          } catch (err) {
            setSessionError(err instanceof Error ? err.message : 'Unable to sync account.');
          } finally {
            setAuthLoading(false);
          }
          return;
        }

        if (!firebaseUser) {
          setIsSignedIn(false);
          setSessionData(null);
          setIsEditingProfile(false);
          setShipments([]);
          setTrucks([]);
          setDrivers([]);
          setReturnMatches([]);
          setNotifications([]);
          setUnreadCount(0);
          setSustainability(null);
          setSchemaError(null);
          setActiveTab('HOME');
          setAuthLoading(false);
          return;
        }

        setIsSignedIn(true);
        setAuthLoading(true);
        try {
          const res = await authFetch('/api/user/me');
          const data = await res.json();
          if (res.status === 401) {
            await logOut();
            return;
          }
          if (!res.ok) throw new Error(data.error || 'Unable to load profile.');
          applySessionBundle(data as UserSessionBundle);
          setActiveTab('HOME');
        } catch (err) {
          setSessionError(err instanceof Error ? err.message : 'Unable to sync account.');
        } finally {
          setAuthLoading(false);
        }
      }
    );
    return () => unsub();
  }, [applySessionBundle]);

  async function handleSelectRole(selected: AppRole) {
    const res = await authFetch('/api/user/role', {
      method: 'POST',
      body: JSON.stringify({ role: selected, preferredLanguage: language }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save selected role.');
    applySessionBundle(data as UserSessionBundle);
  }

  async function handleSubmitOnboarding(
    selected: AppRole,
    formData: Record<string, string | number>
  ) {
    const res = await authFetch('/api/user/onboarding', {
      method: 'POST',
      body: JSON.stringify({ role: selected, ...formData }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save registration details.');
    setIsEditingProfile(false);
    applySessionBundle(data as UserSessionBundle);
  }

  async function handleLanguageConfirmed(lang: Language) {
    if (isSignedIn) {
      try {
        await authFetch('/api/user/language', {
          method: 'PATCH',
          body: JSON.stringify({ language: lang }),
        });
      } catch (err) {
        console.error('Language sync failed:', err);
      }
    }
  }

  async function handleMarkRead(id: string) {
    await authFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ notificationId: id }),
    });
    await refreshMarketplaceData();
  }

  async function handleMarkAllRead() {
    await authFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    await refreshMarketplaceData();
  }

  if (!readyForCockpit || !role || !sessionData) {
    return (
      <>
        <AuthOnboardingFlow
          key={`${sessionData?.user?.uid || 'anon'}-${sessionData?.user?.role || 'none'}-${isEditingProfile ? 'edit' : 'view'}`}
          authLoading={authLoading}
          isSignedIn={isSignedIn}
          sessionData={sessionData}
          editingProfile={isEditingProfile}
          onCancelEditProfile={() => setIsEditingProfile(false)}
          onSelectLanguageModal={() => setIsLanguageModalOpen(true)}
          onSelectRole={handleSelectRole}
          onSubmitOnboarding={handleSubmitOnboarding}
          errorBanner={sessionError}
        />
        <LanguageSelectionModal
          isOpen={isLanguageModalOpen || !hasSelectedInitialLanguage}
          onClose={() => setIsLanguageModalOpen(false)}
          isFirstTime={!hasSelectedInitialLanguage}
          onLanguageConfirmed={handleLanguageConfirmed}
        />
      </>
    );
  }

  const returnAlertCount = returnMatches.filter((m) => m.status === 'ALERTED').length;
  const userEmail = sessionData.user.email || sessionData.user.phone || '';
  const userDisplayName = sessionData.user.displayName || userEmail;

  const commonProps = {
    tab: activeTab,
    onTabChange: setActiveTab,
    shipments,
    notifications,
    unreadCount,
    sustainability,
    realtimeMode,
    schemaError,
    userEmail,
    userDisplayName,
    onRefreshAll: refreshMarketplaceData,
    onMarkRead: handleMarkRead,
    onMarkAllRead: handleMarkAllRead,
    onNotifyToast: notifyToast,
    onOpenLanguageModal: () => setIsLanguageModalOpen(true),
    onEditProfile: () => setIsEditingProfile(true),
    onSignOut: () => {
      void logOut();
    },
  };

  const navItems: Array<{
    id: MarketplaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> =
    role === 'shipper'
      ? [
          { id: 'HOME', label: 'Home', icon: Home },
          { id: 'CREATE', label: 'Create', icon: PackagePlus },
          { id: 'LIST', label: 'Shipments', icon: Package },
          { id: 'ALERTS', label: 'Alerts', icon: Bell, badge: unreadCount },
          { id: 'IMPACT', label: 'Impact', icon: Leaf },
          { id: 'PROFILE', label: 'Profile', icon: User },
        ]
      : role === 'transporter'
      ? [
          { id: 'HOME', label: 'Home', icon: Home },
          { id: 'LIST', label: 'Market', icon: Package },
          { id: 'RETURN_LOADS', label: 'Return AI', icon: Sparkles, badge: returnAlertCount },
          { id: 'FLEET', label: 'Fleet', icon: Truck },
          { id: 'ALERTS', label: 'Alerts', icon: Bell, badge: unreadCount },
          { id: 'PROFILE', label: 'Profile', icon: User },
        ]
      : [
          { id: 'HOME', label: 'My Jobs', icon: Home },
          { id: 'LIST', label: 'History', icon: CheckCircle2 },
          { id: 'ALERTS', label: 'Alerts', icon: Bell, badge: unreadCount },
          { id: 'IMPACT', label: 'Impact', icon: Leaf },
          { id: 'PROFILE', label: 'Profile', icon: User },
        ];

  return (
    <div className="min-h-screen bg-slate-200/70 flex justify-center">
      <div className="w-full max-w-[440px] min-h-screen bg-[#F5F6F8] text-[#1E293B] flex flex-col relative shadow-xl border-x border-slate-200/80">
        {/* Sticky Mobile App Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {activeTab !== 'HOME' ? (
                <button
                  onClick={() => setActiveTab('HOME')}
                  aria-label="Back"
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const next = logoTapCount + 1;
                    if (next >= 3) {
                      setLogoTapCount(0);
                      setStaffGateError(null);
                      setIsStaffGateOpen(true);
                    } else {
                      setLogoTapCount(next);
                    }
                  }}
                  title="TruckBuddy AI (Tap 3x for Staff Portal)"
                  className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Truck className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-teal-700 font-bold leading-none flex items-center gap-1.5">
                  <span>{role} Cockpit</span>
                  {realtimeMode !== 'off' && (
                    <span className="inline-flex items-center gap-0.5 text-emerald-700">
                      <Radio className="w-2.5 h-2.5" />
                      {realtimeMode === 'realtime' ? 'LIVE' : 'SYNC'}
                    </span>
                  )}
                </div>
                <h1 className="text-sm font-bold text-slate-900 truncate mt-0.5">
                  {TAB_TITLES[role][activeTab]}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('ALERTS')}
                className="relative min-h-[36px] min-w-[36px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4 text-teal-700" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsLanguageModalOpen(true)}
                className="min-h-[36px] px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                title="Language"
              >
                <Globe className="w-3.5 h-3.5 text-teal-700" />
                <span>{language === 'hi' ? 'हिं' : 'EN'}</span>
              </button>

              <Link
                href="/showcase"
                className="min-h-[36px] px-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[10px] font-bold flex items-center gap-1"
              >
                <Award className="w-3 h-3 text-amber-300" />
                <span>Demo</span>
              </Link>
            </div>
          </div>
        </header>

        {/* Toast Notification Banner */}
        {toastBanner && (
          <div className="mx-3.5 mt-2.5 p-3 rounded-2xl bg-slate-900 text-white flex items-start justify-between gap-2 shadow-sm">
            <div className="text-xs">
              <div className="font-bold text-teal-300">{toastBanner.title}</div>
              <div className="text-[11px] text-slate-300 mt-0.5">{toastBanner.detail}</div>
            </div>
            <button
              onClick={() => setToastBanner(null)}
              className="text-xs text-slate-400 hover:text-white px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Role-Specific Real-Time Marketplace Workspace */}
        <main className="flex-1 px-3.5 pt-3.5 pb-24 overflow-y-auto">
          {role === 'shipper' && (
            <ShipperMarketplaceView
              {...commonProps}
              shipperProfile={sessionData.shipperProfile}
            />
          )}
          {role === 'transporter' && (
            <TransporterMarketplaceView
              {...commonProps}
              transporterProfile={sessionData.transporterProfile}
              trucks={trucks}
              drivers={drivers}
              returnMatches={returnMatches}
            />
          )}
          {role === 'driver' && (
            <DriverMarketplaceView
              {...commonProps}
              driverProfile={sessionData.driverProfile}
            />
          )}
        </main>

        {/* Fixed Bottom Role Navigation Bar */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[440px] z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-1.5 py-1.5">
          <div
            className="grid items-center"
            style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
          >
            {navItems.map((nav) => {
              const Icon = nav.icon;
              const active = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  onClick={() => setActiveTab(nav.id)}
                  className={`relative min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    active ? 'text-teal-700' : 'text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-semibold mt-0.5 leading-none">
                    {nav.label}
                  </span>
                  {typeof nav.badge === 'number' && nav.badge > 0 && (
                    <span className="absolute top-1 right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                      {nav.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <LanguageSelectionModal
          isOpen={isLanguageModalOpen || !hasSelectedInitialLanguage}
          onClose={() => setIsLanguageModalOpen(false)}
          isFirstTime={!hasSelectedInitialLanguage}
          onLanguageConfirmed={handleLanguageConfirmed}
        />
      </div>

      {/* Desktop Staff / Showcase Quick Links */}
      <Link
        href="/showcase"
        className="hidden lg:flex fixed bottom-5 left-5 z-40 items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-700 to-emerald-700 text-white shadow-xl text-xs font-bold"
      >
        <Award className="w-4 h-4 text-amber-300" />
        <span>4-in-1 Showcase</span>
      </Link>

      <button
        type="button"
        onClick={() => {
          setStaffGateError(null);
          setIsStaffGateOpen(true);
        }}
        className="hidden lg:flex fixed bottom-5 right-5 z-40 items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/90 text-slate-200 border border-slate-700 shadow-lg text-xs font-semibold cursor-pointer"
      >
        <Lock className="w-3.5 h-3.5 text-teal-400" />
        <span>Staff / Admin Portal</span>
      </button>

      {isStaffGateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 text-slate-100 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-teal-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">Admin & Manager Gate</h3>
                  <p className="text-[11px] text-slate-400">Authorized staff only</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsStaffGateOpen(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            {staffGateError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
                {staffGateError}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = staffKeyInput.trim();
                if (clean === 'TB-ADMIN-2026' || clean === 'TB-MANAGER-2026') {
                  setIsStaffGateOpen(false);
                  router.push('/admin');
                } else {
                  setStaffGateError('Invalid Admin or Manager key.');
                }
              }}
              className="space-y-3"
            >
              <div className="relative">
                <input
                  type="password"
                  value={staffKeyInput}
                  onChange={(e) => setStaffKeyInput(e.target.value)}
                  placeholder="Enter staff key"
                  required
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                />
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              </div>
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
              >
                Launch Admin Dashboard
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
