'use client';

import React, { useState } from 'react';
import {
  Truck,
  Package,
  Compass,
  Globe,
  ArrowRight,
  ArrowLeft,
  LogOut,
  ShieldCheck,
  UserCheck,
  CheckCircle2,
  Loader2,
  Phone,
  Mail,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import {
  signInWithGoogle,
  signInWithCredentials,
  logOut,
} from '@/src/lib/firebase.ts';

export type AppRole = 'driver' | 'transporter' | 'shipper';

export interface DbUserRecord {
  id: number;
  uid: string;
  email: string;
  phone?: string | null;
  authProvider?: string;
  displayName: string;
  photoUrl: string | null;
  role: AppRole | null;
  preferredLanguage: 'en' | 'hi';
  onboardingCompleted: boolean;
}

export interface DbDriverProfile {
  id: number;
  userId: number;
  fullName: string;
  phone: string;
  licenseNumber: string;
  licenseType: string;
  experienceYears: number;
  vehicleNumber: string;
  homeCity: string;
  emergencyContact: string;
}

export interface DbTransporterProfile {
  id: number;
  userId: number;
  ownerName: string;
  companyName: string;
  phone: string;
  fleetSize: number;
  gstin: string;
  permitNumber: string;
  operatingCorridor: string;
  baseCity: string;
}

export interface DbShipperProfile {
  id: number;
  userId: number;
  fullName: string;
  companyName: string;
  phone: string;
  gstin: string;
  cargoCategory: string;
  dispatchCity: string;
  membershipPlan: 'STANDARD' | 'PREMIUM' | 'GOLD' | null;
  ridesRemaining: number;
}

export interface UserSessionBundle {
  user: DbUserRecord;
  driverProfile: DbDriverProfile | null;
  transporterProfile: DbTransporterProfile | null;
  shipperProfile: DbShipperProfile | null;
}

interface AuthOnboardingFlowProps {
  authLoading: boolean;
  isSignedIn: boolean;
  sessionData: UserSessionBundle | null;
  editingProfile: boolean;
  onCancelEditProfile: () => void;
  onSelectLanguageModal: () => void;
  onSelectRole: (role: AppRole) => Promise<void>;
  onResetRoleSelection: () => Promise<void>;
  onSubmitOnboarding: (
    role: AppRole,
    formData: Record<string, string | number>
  ) => Promise<void>;
  errorBanner: string | null;
}

export default function AuthOnboardingFlow({
  authLoading,
  isSignedIn,
  sessionData,
  editingProfile,
  onCancelEditProfile,
  onSelectLanguageModal,
  onSelectRole,
  onResetRoleSelection,
  onSubmitOnboarding,
  errorBanner,
}: AuthOnboardingFlowProps) {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const [authActionBusy, setAuthActionBusy] = useState(false);
  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [identifierInput, setIdentifierInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [roleBusy, setRoleBusy] = useState<AppRole | null>(null);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const dbUser = sessionData?.user ?? null;
  const activeRole = dbUser?.role ?? null;
  const defaultName = sessionData?.user?.displayName || '';
  const defaultPhone = sessionData?.user?.phone || '';

  // Driver form state
  const [dFullName, setDFullName] = useState(
    sessionData?.driverProfile?.fullName || defaultName
  );
  const [dPhone, setDPhone] = useState(
    sessionData?.driverProfile?.phone || defaultPhone
  );
  const [dLicenseNo, setDLicenseNo] = useState(
    sessionData?.driverProfile?.licenseNumber || ''
  );
  const [dLicenseType, setDLicenseType] = useState(
    sessionData?.driverProfile?.licenseType || 'HMV (Heavy Motor Vehicle)'
  );
  const [dExpYears, setDExpYears] = useState(
    String(sessionData?.driverProfile?.experienceYears ?? 3)
  );
  const [dVehicleNo, setDVehicleNo] = useState(
    sessionData?.driverProfile?.vehicleNumber || ''
  );
  const [dHomeCity, setDHomeCity] = useState(
    sessionData?.driverProfile?.homeCity || 'Mumbai'
  );
  const [dEmergency, setDEmergency] = useState(
    sessionData?.driverProfile?.emergencyContact || ''
  );

  // Transporter form state
  const [tOwnerName, setTOwnerName] = useState(
    sessionData?.transporterProfile?.ownerName || defaultName
  );
  const [tCompanyName, setTCompanyName] = useState(
    sessionData?.transporterProfile?.companyName || ''
  );
  const [tPhone, setTPhone] = useState(
    sessionData?.transporterProfile?.phone || defaultPhone
  );
  const [tFleetSize, setTFleetSize] = useState(
    String(sessionData?.transporterProfile?.fleetSize ?? 4)
  );
  const [tGstin, setTGstin] = useState(
    sessionData?.transporterProfile?.gstin || ''
  );
  const [tPermitNo, setTPermitNo] = useState(
    sessionData?.transporterProfile?.permitNumber || ''
  );
  const [tCorridor, setTCorridor] = useState(
    sessionData?.transporterProfile?.operatingCorridor || 'Mumbai ↔ Pune'
  );
  const [tBaseCity, setTBaseCity] = useState(
    sessionData?.transporterProfile?.baseCity || 'Mumbai'
  );

  // Shipper form state
  const [sFullName, setSFullName] = useState(
    sessionData?.shipperProfile?.fullName || defaultName
  );
  const [sCompanyName, setSCompanyName] = useState(
    sessionData?.shipperProfile?.companyName || ''
  );
  const [sPhone, setSPhone] = useState(
    sessionData?.shipperProfile?.phone || defaultPhone
  );
  const [sGstin, setSGstin] = useState(
    sessionData?.shipperProfile?.gstin || ''
  );
  const [sCargoCategory, setSCargoCategory] = useState(
    sessionData?.shipperProfile?.cargoCategory || 'Industrial Machinery'
  );
  const [sDispatchCity, setSDispatchCity] = useState(
    sessionData?.shipperProfile?.dispatchCity || 'Mumbai'
  );

  async function handleCredentialSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setAuthActionBusy(true);
    try {
      await signInWithCredentials({
        mode: authMode,
        method: authMethod,
        identifier: identifierInput.trim(),
        password: passwordInput,
        displayName: authMode === 'register' ? nameInput.trim() : undefined,
      });
    } catch (err: unknown) {
      setLocalError(
        err instanceof Error ? err.message : 'Sign-in failed. Please try again.'
      );
    } finally {
      setAuthActionBusy(false);
    }
  }

  async function handleGoogleLogin() {
    setLocalError(null);
    setAuthActionBusy(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
      if (msg.includes('popup-closed-by-user')) {
        setLocalError(
          isHi
            ? 'साइन-इन पॉपअप बंद हो गया। कृपया पुनः प्रयास करें।'
            : 'Sign-in popup was closed. Please try again.'
        );
      } else {
        setLocalError(msg);
      }
    } finally {
      setAuthActionBusy(false);
    }
  }

  async function handlePickRole(r: AppRole) {
    setLocalError(null);
    setRoleBusy(r);
    try {
      await onSelectRole(r);
    } catch (err: unknown) {
      setLocalError(
        err instanceof Error ? err.message : 'Unable to save role selection.'
      );
    } finally {
      setRoleBusy(null);
    }
  }

  async function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault();
    if (!activeRole) return;
    setLocalError(null);
    setSubmitBusy(true);
    try {
      if (activeRole === 'driver') {
        await onSubmitOnboarding('driver', {
          fullName: dFullName,
          phone: dPhone,
          licenseNumber: dLicenseNo,
          licenseType: dLicenseType,
          experienceYears: Number(dExpYears) || 1,
          vehicleNumber: dVehicleNo,
          homeCity: dHomeCity,
          emergencyContact: dEmergency,
        });
      } else if (activeRole === 'transporter') {
        await onSubmitOnboarding('transporter', {
          ownerName: tOwnerName,
          companyName: tCompanyName,
          phone: tPhone,
          fleetSize: Number(tFleetSize) || 1,
          gstin: tGstin,
          permitNumber: tPermitNo,
          operatingCorridor: tCorridor,
          baseCity: tBaseCity,
        });
      } else if (activeRole === 'shipper') {
        await onSubmitOnboarding('shipper', {
          fullName: sFullName,
          companyName: sCompanyName,
          phone: sPhone,
          gstin: sGstin,
          cargoCategory: sCargoCategory,
          dispatchCity: sDispatchCity,
        });
      }
    } catch (err: unknown) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Unable to save registration details.'
      );
    } finally {
      setSubmitBusy(false);
    }
  }

  const combinedError = localError || errorBanner;

  return (
    <div className="min-h-screen bg-slate-200/70 flex justify-center">
      <div className="w-full max-w-[440px] min-h-screen bg-[#F5F6F8] text-[#1E293B] flex flex-col relative shadow-xl border-x border-slate-200/80">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">
                TruckBuddy
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {isHi ? 'स्मार्ट फ्रेट नेटवर्क' : 'Smart Freight Workspace'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSelectLanguageModal}
              className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-teal-700" />
              <span>{isHi ? 'हिंदी' : 'English'}</span>
            </button>

            {isSignedIn && (
              <button
                type="button"
                onClick={() => logOut()}
                title={isHi ? 'साइन आउट' : 'Sign out'}
                className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isHi ? 'लॉग आउट' : 'Sign out'}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 flex flex-col justify-center">
          {combinedError && (
            <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
              {combinedError}
            </div>
          )}

          {/* LOADING STATE */}
          {authLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-8 flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-7 h-7 text-teal-700 animate-spin" />
              <div className="text-sm font-semibold text-slate-900">
                {isHi ? 'आपका खाता लोड हो रहा है...' : 'Loading your workspace...'}
              </div>
            </div>
          ) : !isSignedIn ? (
            /* STEP 1: USER LOGIN PAGE (Mobile Number, Gmail/Email, or Google) */
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4 shadow-xs">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('login');
                          setLocalError(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                          authMode === 'login'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {isHi ? 'साइन इन' : 'Sign In'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('register');
                          setLocalError(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                          authMode === 'register'
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {isHi ? 'नया खाता' : 'New Account'}
                      </button>
                    </div>
                  </div>
                  <h1 className="text-xl font-bold text-slate-900 tracking-tight pt-1">
                    {authMode === 'register'
                      ? isHi
                        ? 'ट्रकबड्डी खाता बनाएं'
                        : 'Create TruckBuddy Account'
                      : isHi
                      ? 'अपने खाते में साइन इन करें'
                      : 'Sign in to TruckBuddy'}
                  </h1>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isHi
                      ? 'मोबाइल नंबर, Gmail / ईमेल या Google से लॉग इन करें और अपना ड्राइवर, ट्रांसपोर्टर या शिपर कॉकपिट खोलें।'
                      : 'Log in with your Mobile Number, Gmail / Email, or Google to access your Driver, Transporter, or Shipper cockpit.'}
                  </p>
                </div>

                {/* Method Selector: Mobile Number vs Gmail / Email */}
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('phone');
                      setIdentifierInput('');
                      setLocalError(null);
                    }}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      authMethod === 'phone'
                        ? 'bg-white text-teal-800 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{isHi ? 'मोबाइल नंबर' : 'Mobile Number'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('email');
                      setIdentifierInput('');
                      setLocalError(null);
                    }}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      authMethod === 'email'
                        ? 'bg-white text-teal-800 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{isHi ? 'Gmail / ईमेल' : 'Gmail / Email'}</span>
                  </button>
                </div>

                {/* Mobile Number or Gmail/Email Form */}
                <form onSubmit={handleCredentialSubmit} className="space-y-3">
                  {authMode === 'register' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {isHi ? 'पूरा नाम (वैकल्पिक)' : 'Full Name (Optional)'}
                      </label>
                      <input
                        type="text"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder={
                          isHi ? 'जैसे: विक्रम राठौड़' : 'e.g. Vikram Rathore'
                        }
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  )}

                  {authMethod === 'phone' ? (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {isHi ? 'मोबाइल नंबर *' : 'Mobile Number *'}
                      </label>
                      <div className="flex items-center h-11 rounded-xl border border-slate-200 focus-within:border-teal-600 overflow-hidden bg-white">
                        <span className="px-3 h-full flex items-center bg-slate-50 border-r border-slate-200 text-xs font-semibold text-slate-700 select-none">
                          +91
                        </span>
                        <input
                          type="tel"
                          inputMode="tel"
                          required
                          value={identifierInput}
                          onChange={(e) => setIdentifierInput(e.target.value)}
                          placeholder="98765 43210"
                          className="flex-1 h-full px-3 text-xs text-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {isHi ? 'Gmail / ईमेल पता *' : 'Gmail / Email Address *'}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                        <input
                          type="email"
                          required
                          value={identifierInput}
                          onChange={(e) => setIdentifierInput(e.target.value)}
                          placeholder="name@gmail.com"
                          className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {isHi
                        ? authMode === 'register'
                          ? 'पासवर्ड बनाएं (न्यूनतम 6 अक्षर) *'
                          : 'पासवर्ड *'
                        : authMode === 'register'
                        ? 'Create Password (min 6 chars) *'
                        : 'Password *'}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="••••••"
                        className="w-full h-11 pl-9 pr-10 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={
                          showPassword ? 'Hide password' : 'Show password'
                        }
                        className="absolute right-2.5 top-2.5 w-6 h-6 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={authActionBusy}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {authActionBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : authMethod === 'phone' ? (
                      <Phone className="w-4 h-4" />
                    ) : (
                      <Mail className="w-4 h-4" />
                    )}
                    <span>
                      {authActionBusy
                        ? isHi
                          ? 'कृपया प्रतीक्षा करें...'
                          : 'Please wait...'
                        : authMode === 'register'
                        ? isHi
                          ? 'खाता बनाएं और आगे बढ़ें'
                          : 'Create Account & Continue'
                        : authMethod === 'phone'
                        ? isHi
                          ? 'मोबाइल से साइन इन करें'
                          : 'Sign In with Mobile'
                        : isHi
                        ? 'Gmail / ईमेल से साइन इन करें'
                        : 'Sign In with Gmail / Email'}
                    </span>
                  </button>
                </form>

                {/* Divider */}
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-[11px] font-semibold text-slate-400 uppercase">
                    {isHi ? 'या' : 'or'}
                  </span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                {/* Continue with Google */}
                <button
                  type="button"
                  disabled={authActionBusy}
                  onClick={handleGoogleLogin}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                >
                  <UserCheck className="w-4 h-4 text-teal-400" />
                  <span>
                    {isHi ? 'Google से जारी रखें' : 'Continue with Google'}
                  </span>
                </button>
              </div>
            </div>
          ) : !activeRole ? (
            /* STEP 2: STARTING 3-OPTION ROLE SELECTION */
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-1.5">
                <div className="text-xs text-slate-500">
                  {dbUser?.email || dbUser?.phone || ''}
                </div>
                <h1 className="text-lg font-bold text-slate-900">
                  {isHi
                    ? 'आप ट्रकबड्डी का उपयोग किस रूप में कर रहे हैं?'
                    : 'How are you using TruckBuddy?'}
                </h1>
                <p className="text-xs text-slate-600">
                  {isHi
                    ? 'नीचे दिए गए तीन विकल्पों में से एक चुनें। आपको केवल उसी भूमिका का कॉकपिट दिखाया जाएगा।'
                    : 'Choose one of the three options below. Only the cockpit for your selected role will be displayed.'}
                </p>
              </div>

              <div className="space-y-3">
                {/* Option 1: Driver */}
                <button
                  type="button"
                  disabled={roleBusy !== null}
                  onClick={() => handlePickRole('driver')}
                  className="w-full text-left bg-white hover:bg-slate-50 rounded-2xl border border-slate-200 hover:border-teal-600 p-4 flex items-center justify-between gap-3 cursor-pointer transition-all shadow-2xs"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                      <Compass className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {isHi ? 'ड्राइवर (Driver)' : 'Driver'}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {isHi
                          ? 'सौंपी गई ट्रिप, मौसम-सुरक्षित रूट नेविगेशन और रिटर्न बैकहाल लोड देखें।'
                          : 'View assigned trips, weather-safe route navigation, trip status, and return backhaul.'}
                      </p>
                    </div>
                  </div>
                  {roleBusy === 'driver' ? (
                    <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {/* Option 2: Transporter */}
                <button
                  type="button"
                  disabled={roleBusy !== null}
                  onClick={() => handlePickRole('transporter')}
                  className="w-full text-left bg-white hover:bg-slate-50 rounded-2xl border border-slate-200 hover:border-teal-600 p-4 flex items-center justify-between gap-3 cursor-pointer transition-all shadow-2xs"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {isHi ? 'ट्रांसपोर्टर (Transporter)' : 'Transporter'}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {isHi
                          ? 'अपने फ्लीट ट्रक्स, ड्राइवर असाइनमेंट, एआई बैकहाल लोड और कमाई प्रबंधित करें।'
                          : 'Manage your fleet trucks, rated drivers, AI return loads, and GST freight bills.'}
                      </p>
                    </div>
                  </div>
                  {roleBusy === 'transporter' ? (
                    <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {/* Option 3: Shipper */}
                <button
                  type="button"
                  disabled={roleBusy !== null}
                  onClick={() => handlePickRole('shipper')}
                  className="w-full text-left bg-white hover:bg-slate-50 rounded-2xl border border-slate-200 hover:border-teal-600 p-4 flex items-center justify-between gap-3 cursor-pointer transition-all shadow-2xs"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {isHi ? 'शिपर (Shipper)' : 'Shipper'}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        {isHi
                          ? 'शिपमेंट बनाएं, लाइव जीपीएस ट्रैक करें, मेंबरशिप चुनें और बिल का भुगतान करें।'
                          : 'Create shipments, track live trucks, choose membership plans, and settle bills.'}
                      </p>
                    </div>
                  </div>
                  {roleBusy === 'shipper' ? (
                    <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* STEP 3: ROLE-SPECIFIC ONBOARDING FORM */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={
                    editingProfile ? onCancelEditProfile : onResetRoleSelection
                  }
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>
                    {editingProfile
                      ? isHi
                        ? 'कॉकपिट पर लौटें'
                        : 'Back to Cockpit'
                      : isHi
                      ? 'भूमिका बदलें'
                      : 'Change Role'}
                  </span>
                </button>
                <span className="text-xs font-semibold text-teal-700">
                  {activeRole === 'driver'
                    ? isHi
                      ? 'ड्राइवर पंजीकरण'
                      : 'Driver Onboarding'
                    : activeRole === 'transporter'
                    ? isHi
                      ? 'ट्रांसपोर्टर पंजीकरण'
                      : 'Transporter Onboarding'
                    : isHi
                    ? 'शिपर पंजीकरण'
                    : 'Shipper Onboarding'}
                </span>
              </div>

              <form
                onSubmit={handleSubmitForm}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3.5 shadow-xs"
              >
                <div className="space-y-1 pb-2 border-b border-slate-100">
                  <h2 className="text-base font-bold text-slate-900">
                    {activeRole === 'driver'
                      ? isHi
                        ? 'ड्राइवर विवरण दर्ज करें'
                        : 'Driver Details'
                      : activeRole === 'transporter'
                      ? isHi
                        ? 'ट्रांसपोर्टर विवरण दर्ज करें'
                        : 'Transporter Details'
                      : isHi
                      ? 'शिपर विवरण दर्ज करें'
                      : 'Shipper Details'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isHi
                      ? 'कॉकपिट में प्रवेश करने के लिए अपनी जानकारी भरें।'
                      : 'Complete your information below to enter your cockpit.'}
                  </p>
                </div>

                {activeRole === 'driver' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {isHi ? 'पूरा नाम *' : 'Full Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={dFullName}
                        onChange={(e) => setDFullName(e.target.value)}
                        placeholder="e.g. Vikram Rathore"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'मोबाइल नंबर *' : 'Mobile Number *'}
                        </label>
                        <input
                          type="tel"
                          required
                          value={dPhone}
                          onChange={(e) => setDPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'अनुभव (वर्ष) *' : 'Experience (Years) *'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          required
                          value={dExpYears}
                          onChange={(e) => setDExpYears(e.target.value)}
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {isHi
                          ? 'ड्राइविंग लाइसेंस नंबर *'
                          : 'Driving License Number *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={dLicenseNo}
                        onChange={(e) => setDLicenseNo(e.target.value)}
                        placeholder="MH-02-20190048123"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono uppercase text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'लाइसेंस श्रेणी *' : 'License Class *'}
                        </label>
                        <select
                          value={dLicenseType}
                          onChange={(e) => setDLicenseType(e.target.value)}
                          className="w-full h-11 px-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:border-teal-600"
                        >
                          <option value="HMV (Heavy Motor Vehicle)">
                            HMV (Heavy Motor)
                          </option>
                          <option value="Multi-Axle Trailer">
                            Multi-Axle Trailer
                          </option>
                          <option value="LCV (Light Commercial)">
                            LCV (Light Commercial)
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'ट्रक नंबर *' : 'Vehicle Number *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={dVehicleNo}
                          onChange={(e) => setDVehicleNo(e.target.value)}
                          placeholder="MH-04-DK-4821"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono uppercase text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'बेस शहर *' : 'Home Hub City *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={dHomeCity}
                          onChange={(e) => setDHomeCity(e.target.value)}
                          placeholder="Mumbai"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'आपातकालीन संपर्क *' : 'Emergency Contact *'}
                        </label>
                        <input
                          type="tel"
                          required
                          value={dEmergency}
                          onChange={(e) => setDEmergency(e.target.value)}
                          placeholder="+91 98201 11223"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                  </>
                )}

                {activeRole === 'transporter' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {isHi ? 'फ्लीट मालिक का नाम *' : 'Owner Full Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={tOwnerName}
                        onChange={(e) => setTOwnerName(e.target.value)}
                        placeholder="e.g. Rajesh Verma"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {isHi
                          ? 'ट्रांसपोर्ट कंपनी का नाम *'
                          : 'Transport / Fleet Company *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={tCompanyName}
                        onChange={(e) => setTCompanyName(e.target.value)}
                        placeholder="e.g. Sahyadri Express Logistics"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'मोबाइल नंबर *' : 'Business Phone *'}
                        </label>
                        <input
                          type="tel"
                          required
                          value={tPhone}
                          onChange={(e) => setTPhone(e.target.value)}
                          placeholder="+91 98200 12345"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'फ्लीट में ट्रक संख्या *' : 'Fleet Size (Trucks) *'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={5000}
                          required
                          value={tFleetSize}
                          onChange={(e) => setTFleetSize(e.target.value)}
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          GSTIN *
                        </label>
                        <input
                          type="text"
                          required
                          value={tGstin}
                          onChange={(e) => setTGstin(e.target.value)}
                          placeholder="27AABCS1429B1Z5"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono uppercase text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'परमिट नंबर *' : 'Permit Number *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={tPermitNo}
                          onChange={(e) => setTPermitNo(e.target.value)}
                          placeholder="NP-MH-2026-884"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono uppercase text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'मुख्य कॉरिडोर *' : 'Operating Corridor *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={tCorridor}
                          onChange={(e) => setTCorridor(e.target.value)}
                          placeholder="Mumbai ↔ Pune"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'बेस शहर *' : 'Base Hub City *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={tBaseCity}
                          onChange={(e) => setTBaseCity(e.target.value)}
                          placeholder="Mumbai"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                  </>
                )}

                {activeRole === 'shipper' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {isHi ? 'पूरा नाम *' : 'Contact Full Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={sFullName}
                        onChange={(e) => setSFullName(e.target.value)}
                        placeholder="e.g. Ananya Deshmukh"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {isHi ? 'कंपनी / व्यवसाय का नाम *' : 'Company / Business Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={sCompanyName}
                        onChange={(e) => setSCompanyName(e.target.value)}
                        placeholder="e.g. Chakan Auto Components"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'मोबाइल नंबर *' : 'Business Phone *'}
                        </label>
                        <input
                          type="tel"
                          required
                          value={sPhone}
                          onChange={(e) => setSPhone(e.target.value)}
                          placeholder="+91 98111 22334"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'GSTIN (वैकल्पिक)' : 'GSTIN (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={sGstin}
                          onChange={(e) => setSGstin(e.target.value)}
                          placeholder="27AABCC4491E1Z2"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono uppercase text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'मुख्य माल प्रकार *' : 'Primary Cargo Type *'}
                        </label>
                        <select
                          value={sCargoCategory}
                          onChange={(e) => setSCargoCategory(e.target.value)}
                          className="w-full h-11 px-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:border-teal-600"
                        >
                          <option value="Industrial Machinery">
                            Industrial Machinery
                          </option>
                          <option value="FMCG & Retail">FMCG & Retail</option>
                          <option value="Pharma & Cold Chain">
                            Pharma & Cold Chain
                          </option>
                          <option value="Agro & Grains">Agro & Grains</option>
                          <option value="Electronics & Auto Parts">
                            Electronics & Auto
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'डिस्पैच शहर *' : 'Dispatch Hub City *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={sDispatchCity}
                          onChange={(e) => setSDispatchCity(e.target.value)}
                          placeholder="Mumbai"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={submitBusy}
                  className="w-full min-h-[48px] mt-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {submitBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    {submitBusy
                      ? isHi
                        ? 'सहेजा जा रहा है...'
                        : 'Saving to Supabase...'
                      : activeRole === 'driver'
                      ? isHi
                        ? 'सहेजें और ड्राइवर कॉकपिट खोलें'
                        : 'Save & Enter Driver Cockpit'
                      : activeRole === 'transporter'
                      ? isHi
                        ? 'सहेजें और ट्रांसपोर्टर कॉकपिट खोलें'
                        : 'Save & Enter Transporter Cockpit'
                      : isHi
                      ? 'सहेजें और शिपर कॉकपिट खोलें'
                      : 'Save & Enter Shipper Cockpit'}
                  </span>
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
