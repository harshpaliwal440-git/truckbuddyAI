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
  getFriendlyAuthError,
} from '@/src/lib/firebase.ts';
import {
  sanitizeIndianPhone,
  isValidIndianPhone,
  sanitizeEmail,
  isValidEmail,
  sanitizeLettersOnly,
  sanitizeGstin,
  isValidGstin,
  sanitizeAlphaNumDash,
  sanitizeBoundedIntString,
  allowDigitsKeyDown,
  sanitizeCorridorText,
  sanitizeCompanyText,
} from '@/lib/validators.ts';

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
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoMessage, setDemoMessage] = useState<string | null>(null);

  async function handleProvisionAndFillDemo(
    role: AppRole,
    email: string
  ) {
    setLocalError(null);
    setDemoMessage(null);
    setDemoBusy(true);
    try {
      const setupRes = await fetch('/api/demo/setup', { method: 'POST' });
      const setupData = (await setupRes.json()) as { error?: string };
      if (!setupRes.ok) {
        setLocalError(
          setupData.error ||
            'Could not initialize demo accounts. Please run supabase/truckbuddy_full_schema.sql in Supabase first.'
        );
        return;
      }
      setAuthMode('login');
      setAuthMethod('email');
      setIdentifierInput(email);
      setPasswordInput('DemoPassword@123');
      setDemoMessage(
        `Demo ${role} credentials ready (${email}). Signing in via Supabase...`
      );
      await signInWithCredentials({
        mode: 'login',
        method: 'email',
        identifier: email,
        password: 'DemoPassword@123',
      });
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Demo login failed.'
      );
    } finally {
      setDemoBusy(false);
    }
  }

  const dbUser = sessionData?.user ?? null;
  const activeRole = dbUser?.role ?? null;
  const defaultName = sessionData?.user?.displayName || '';
  const defaultPhone = sanitizeIndianPhone(sessionData?.user?.phone || '');

  // Driver form state
  const [dFullName, setDFullName] = useState(
    sessionData?.driverProfile?.fullName || defaultName
  );
  const [dPhone, setDPhone] = useState(
    sanitizeIndianPhone(sessionData?.driverProfile?.phone || defaultPhone)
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
    sessionData?.driverProfile?.homeCity || ''
  );
  const [dEmergency, setDEmergency] = useState(
    sanitizeIndianPhone(sessionData?.driverProfile?.emergencyContact || '')
  );

  // Transporter form state
  const [tOwnerName, setTOwnerName] = useState(
    sessionData?.transporterProfile?.ownerName || defaultName
  );
  const [tCompanyName, setTCompanyName] = useState(
    sessionData?.transporterProfile?.companyName || ''
  );
  const [tPhone, setTPhone] = useState(
    sanitizeIndianPhone(sessionData?.transporterProfile?.phone || defaultPhone)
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
    sessionData?.transporterProfile?.operatingCorridor || ''
  );
  const [tBaseCity, setTBaseCity] = useState(
    sessionData?.transporterProfile?.baseCity || ''
  );

  // Shipper form state
  const [sFullName, setSFullName] = useState(
    sessionData?.shipperProfile?.fullName || defaultName
  );
  const [sCompanyName, setSCompanyName] = useState(
    sessionData?.shipperProfile?.companyName || ''
  );
  const [sPhone, setSPhone] = useState(
    sanitizeIndianPhone(sessionData?.shipperProfile?.phone || defaultPhone)
  );
  const [sGstin, setSGstin] = useState(
    sessionData?.shipperProfile?.gstin || ''
  );
  const [sCargoCategory, setSCargoCategory] = useState(
    sessionData?.shipperProfile?.cargoCategory || 'Industrial Machinery'
  );
  const [sDispatchCity, setSDispatchCity] = useState(
    sessionData?.shipperProfile?.dispatchCity || ''
  );

  async function handleCredentialSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (authMethod === 'phone') {
      const digits = sanitizeIndianPhone(identifierInput);
      if (!isValidIndianPhone(digits)) {
        setLocalError(
          isHi
            ? 'कृपया ठीक 10 अंकों का वैध मोबाइल नंबर दर्ज करें (6-9 से शुरू, केवल अंक)।'
            : 'Please enter a valid 10-digit mobile number (starting with 6-9, digits only).'
        );
        return;
      }
    } else if (!isValidEmail(identifierInput)) {
      setLocalError(
        isHi
          ? 'कृपया एक वैध Gmail या ईमेल पता दर्ज करें।'
          : 'Please enter a valid Gmail or email address.'
      );
      return;
    }

    if (passwordInput.length < 6 || passwordInput.length > 128) {
      setLocalError(
        isHi
          ? 'पासवर्ड 6 से 128 अक्षरों के बीच होना चाहिए।'
          : 'Password must be between 6 and 128 characters.'
      );
      return;
    }

    setAuthActionBusy(true);
    try {
      await signInWithCredentials({
        mode: authMode,
        method: authMethod,
        identifier:
          authMethod === 'phone'
            ? sanitizeIndianPhone(identifierInput)
            : sanitizeEmail(identifierInput),
        password: passwordInput,
        displayName:
          authMode === 'register'
            ? sanitizeLettersOnly(nameInput, 100).trim()
            : undefined,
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
      setLocalError(getFriendlyAuthError(err, isHi));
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

    if (activeRole === 'driver') {
      if (!isValidIndianPhone(dPhone)) {
        setLocalError(
          isHi
            ? 'ड्राइवर मोबाइल नंबर ठीक 10 अंकों का होना चाहिए (6-9 से शुरू)।'
            : 'Mobile number must be exactly 10 digits (starting with 6-9).'
        );
        return;
      }
      if (!isValidIndianPhone(dEmergency)) {
        setLocalError(
          isHi
            ? 'आपातकालीन संपर्क नंबर ठीक 10 अंकों का होना चाहिए (6-9 से शुरू)।'
            : 'Emergency contact must be exactly 10 digits (starting with 6-9).'
        );
        return;
      }
      const exp = Number(dExpYears);
      if (!dExpYears || !Number.isInteger(exp) || exp < 0 || exp > 60) {
        setLocalError(
          isHi
            ? 'अनुभव वर्ष 0 से 60 के बीच एक पूर्ण संख्या होनी चाहिए।'
            : 'Experience must be a whole number between 0 and 60 years.'
        );
        return;
      }
      if (dLicenseNo.length < 8) {
        setLocalError(
          isHi
            ? 'कृपया वैध ड्राइविंग लाइसेंस नंबर दर्ज करें (कम से कम 8 अक्षर/अंक)।'
            : 'Please enter a valid Driving License number (8-25 characters).'
        );
        return;
      }
      if (dVehicleNo.length < 6) {
        setLocalError(
          isHi
            ? 'कृपया वैध ट्रक नंबर दर्ज करें (जैसे: MH-04-DK-4821)।'
            : 'Please enter a valid Vehicle Number (e.g. MH-04-DK-4821).'
        );
        return;
      }
    } else if (activeRole === 'transporter') {
      if (!isValidIndianPhone(tPhone)) {
        setLocalError(
          isHi
            ? 'मोबाइल नंबर ठीक 10 अंकों का होना चाहिए (6-9 से शुरू)।'
            : 'Business phone must be exactly 10 digits (starting with 6-9).'
        );
        return;
      }
      const fleet = Number(tFleetSize);
      if (!tFleetSize || !Number.isInteger(fleet) || fleet < 1 || fleet > 5000) {
        setLocalError(
          isHi
            ? 'फ्लीट आकार 1 से 5000 के बीच एक पूर्ण संख्या होनी चाहिए।'
            : 'Fleet size must be a whole number between 1 and 5000.'
        );
        return;
      }
      if (!isValidGstin(tGstin)) {
        setLocalError(
          isHi
            ? 'कृपया वैध 15-अक्षरीय GSTIN दर्ज करें (जैसे: 27AABCS1429B1Z5)।'
            : 'Please enter a valid 15-character GSTIN (e.g. 27AABCS1429B1Z5).'
        );
        return;
      }
    } else if (activeRole === 'shipper') {
      if (!isValidIndianPhone(sPhone)) {
        setLocalError(
          isHi
            ? 'मोबाइल नंबर ठीक 10 अंकों का होना चाहिए (6-9 से शुरू)।'
            : 'Business phone must be exactly 10 digits (starting with 6-9).'
        );
        return;
      }
      if (sGstin.trim() && !isValidGstin(sGstin)) {
        setLocalError(
          isHi
            ? 'कृपया वैध 15-अक्षरीय GSTIN दर्ज करें या इसे खाली छोड़ें।'
            : 'Please enter a valid 15-character GSTIN or leave it blank.'
        );
        return;
      }
    }

    setSubmitBusy(true);
    try {
      if (activeRole === 'driver') {
        await onSubmitOnboarding('driver', {
          fullName: dFullName.trim(),
          phone: dPhone,
          licenseNumber: dLicenseNo,
          licenseType: dLicenseType,
          experienceYears: Number(dExpYears),
          vehicleNumber: dVehicleNo,
          homeCity: dHomeCity.trim(),
          emergencyContact: dEmergency,
        });
      } else if (activeRole === 'transporter') {
        await onSubmitOnboarding('transporter', {
          ownerName: tOwnerName.trim(),
          companyName: tCompanyName.trim(),
          phone: tPhone,
          fleetSize: Number(tFleetSize),
          gstin: tGstin,
          permitNumber: tPermitNo,
          operatingCorridor: tCorridor.trim(),
          baseCity: tBaseCity.trim(),
        });
      } else if (activeRole === 'shipper') {
        await onSubmitOnboarding('shipper', {
          fullName: sFullName.trim(),
          companyName: sCompanyName.trim(),
          phone: sPhone,
          gstin: sGstin,
          cargoCategory: sCargoCategory,
          dispatchCity: sDispatchCity.trim(),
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
                        maxLength={100}
                        value={nameInput}
                        onChange={(e) =>
                          setNameInput(sanitizeLettersOnly(e.target.value, 100))
                        }
                        placeholder={
                          isHi ? 'जैसे: विक्रम राठौड़' : 'e.g. Vikram Rathore'
                        }
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  )}

                  {authMethod === 'phone' ? (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-semibold text-slate-600">
                          {isHi ? 'मोबाइल नंबर (10 अंक) *' : 'Mobile Number (10 digits) *'}
                        </label>
                        <span
                          className={`text-[10px] font-mono font-semibold ${
                            identifierInput.length === 10
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {identifierInput.length}/10
                        </span>
                      </div>
                      <div className="flex items-center h-11 rounded-xl border border-slate-200 focus-within:border-teal-600 overflow-hidden bg-white">
                        <span className="px-3 h-full flex items-center bg-slate-50 border-r border-slate-200 text-xs font-semibold text-slate-700 select-none">
                          +91
                        </span>
                        <input
                          type="tel"
                          inputMode="numeric"
                          pattern="[6-9][0-9]{9}"
                          maxLength={10}
                          autoComplete="tel-national"
                          required
                          value={identifierInput}
                          onKeyDown={allowDigitsKeyDown}
                          onChange={(e) =>
                            setIdentifierInput(sanitizeIndianPhone(e.target.value))
                          }
                          placeholder="9876543210"
                          className="flex-1 h-full px-3 text-xs font-mono tracking-wider text-slate-900 focus:outline-none"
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
                          maxLength={180}
                          autoComplete="email"
                          required
                          value={identifierInput}
                          onChange={(e) =>
                            setIdentifierInput(sanitizeEmail(e.target.value))
                          }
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

                {/* Real Supabase Evaluation Demo Accounts */}
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-teal-800">
                      {isHi ? 'मूल्यांकन डेमो खाते (Supabase)' : 'Evaluation Demo Accounts (Supabase)'}
                    </span>
                    <span className="text-[10px] text-slate-400">Real DB Auth</span>
                  </div>
                  {demoMessage && (
                    <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-medium">
                      {demoMessage}
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      disabled={demoBusy || authActionBusy}
                      onClick={() =>
                        void handleProvisionAndFillDemo(
                          'shipper',
                          'shipper.demo@truckbuddy.ai'
                        )
                      }
                      className="min-h-[38px] px-2 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                    >
                      Shipper Demo
                    </button>
                    <button
                      type="button"
                      disabled={demoBusy || authActionBusy}
                      onClick={() =>
                        void handleProvisionAndFillDemo(
                          'transporter',
                          'transporter.demo@truckbuddy.ai'
                        )
                      }
                      className="min-h-[38px] px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                    >
                      Transporter
                    </button>
                    <button
                      type="button"
                      disabled={demoBusy || authActionBusy}
                      onClick={() =>
                        void handleProvisionAndFillDemo(
                          'driver',
                          'driver.demo@truckbuddy.ai'
                        )
                      }
                      className="min-h-[38px] px-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                    >
                      Driver Demo
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-snug">
                    Creates &amp; signs in real Supabase accounts with locked roles, fleet truck <span className="font-mono font-semibold">MP09HH8821</span>, and zero pre-generated shipments.
                  </p>
                </div>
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
                    ? 'नीचे दिए गए तीन विकल्पों में से एक चुनें। सुरक्षा के लिए, एक बार चुनी गई भूमिका खाते के साथ स्थायी रूप से लॉक हो जाती है।'
                    : 'Choose one of the three options below. For security, your selected role is permanently locked to your account and cannot be switched later.'}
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
              <div className="flex items-center justify-between gap-2">
                {editingProfile ? (
                  <button
                    type="button"
                    onClick={onCancelEditProfile}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isHi ? 'कॉकपिट पर लौटें' : 'Back to Cockpit'}</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                    <Lock className="w-3 h-3 text-teal-700" />
                    <span>
                      {isHi ? 'भूमिका लॉक' : 'Role Locked'}:{' '}
                      <span className="capitalize">{activeRole}</span>
                    </span>
                  </div>
                )}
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
                        maxLength={100}
                        value={dFullName}
                        onChange={(e) =>
                          setDFullName(sanitizeLettersOnly(e.target.value, 100))
                        }
                        placeholder="e.g. Vikram Rathore"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'मोबाइल नंबर (10 अंक) *' : 'Mobile (10 digits) *'}
                        </label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          pattern="[6-9][0-9]{9}"
                          maxLength={10}
                          required
                          value={dPhone}
                          onKeyDown={allowDigitsKeyDown}
                          onChange={(e) =>
                            setDPhone(sanitizeIndianPhone(e.target.value))
                          }
                          placeholder="9876543210"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'अनुभव (0-60 वर्ष) *' : 'Experience (Years) *'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={2}
                          required
                          value={dExpYears}
                          onKeyDown={allowDigitsKeyDown}
                          onChange={(e) =>
                            setDExpYears(
                              sanitizeBoundedIntString(e.target.value, 2, 60)
                            )
                          }
                          placeholder="3"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-teal-600"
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
                        maxLength={25}
                        value={dLicenseNo}
                        onChange={(e) =>
                          setDLicenseNo(sanitizeAlphaNumDash(e.target.value, 25))
                        }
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
                          maxLength={15}
                          value={dVehicleNo}
                          onChange={(e) =>
                            setDVehicleNo(sanitizeAlphaNumDash(e.target.value, 15))
                          }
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
                          maxLength={60}
                          value={dHomeCity}
                          onChange={(e) =>
                            setDHomeCity(sanitizeLettersOnly(e.target.value, 60))
                          }
                          placeholder="e.g. Mumbai"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'आपातकालीन नंबर (10 अंक) *' : 'Emergency (10 digits) *'}
                        </label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          pattern="[6-9][0-9]{9}"
                          maxLength={10}
                          required
                          value={dEmergency}
                          onKeyDown={allowDigitsKeyDown}
                          onChange={(e) =>
                            setDEmergency(sanitizeIndianPhone(e.target.value))
                          }
                          placeholder="9820111223"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-teal-600"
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
                        maxLength={100}
                        value={tOwnerName}
                        onChange={(e) =>
                          setTOwnerName(sanitizeLettersOnly(e.target.value, 100))
                        }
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
                        maxLength={120}
                        value={tCompanyName}
                        onChange={(e) =>
                          setTCompanyName(sanitizeCompanyText(e.target.value, 120))
                        }
                        placeholder="e.g. Sahyadri Express Logistics"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'मोबाइल नंबर (10 अंक) *' : 'Business Phone *'}
                        </label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          pattern="[6-9][0-9]{9}"
                          maxLength={10}
                          required
                          value={tPhone}
                          onKeyDown={allowDigitsKeyDown}
                          onChange={(e) =>
                            setTPhone(sanitizeIndianPhone(e.target.value))
                          }
                          placeholder="9820012345"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'फ्लीट में ट्रक संख्या *' : 'Fleet Size (Trucks) *'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          required
                          value={tFleetSize}
                          onKeyDown={allowDigitsKeyDown}
                          onChange={(e) =>
                            setTFleetSize(
                              sanitizeBoundedIntString(e.target.value, 4, 5000)
                            )
                          }
                          placeholder="4"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          GSTIN (15 chars) *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={15}
                          value={tGstin}
                          onChange={(e) => setTGstin(sanitizeGstin(e.target.value))}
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
                          maxLength={25}
                          value={tPermitNo}
                          onChange={(e) =>
                            setTPermitNo(sanitizeAlphaNumDash(e.target.value, 25))
                          }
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
                          maxLength={100}
                          value={tCorridor}
                          onChange={(e) =>
                            setTCorridor(sanitizeCorridorText(e.target.value, 100))
                          }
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
                          maxLength={60}
                          value={tBaseCity}
                          onChange={(e) =>
                            setTBaseCity(sanitizeLettersOnly(e.target.value, 60))
                          }
                          placeholder="e.g. Mumbai"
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
                        maxLength={100}
                        value={sFullName}
                        onChange={(e) =>
                          setSFullName(sanitizeLettersOnly(e.target.value, 100))
                        }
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
                        maxLength={120}
                        value={sCompanyName}
                        onChange={(e) =>
                          setSCompanyName(sanitizeCompanyText(e.target.value, 120))
                        }
                        placeholder="e.g. Chakan Auto Components"
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'मोबाइल नंबर (10 अंक) *' : 'Business Phone *'}
                        </label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          pattern="[6-9][0-9]{9}"
                          maxLength={10}
                          required
                          value={sPhone}
                          onKeyDown={allowDigitsKeyDown}
                          onChange={(e) =>
                            setSPhone(sanitizeIndianPhone(e.target.value))
                          }
                          placeholder="9811122334"
                          className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {isHi ? 'GSTIN (वैकल्पिक, 15)' : 'GSTIN (Optional, 15)'}
                        </label>
                        <input
                          type="text"
                          maxLength={15}
                          value={sGstin}
                          onChange={(e) => setSGstin(sanitizeGstin(e.target.value))}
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
                          maxLength={60}
                          value={sDispatchCity}
                          onChange={(e) =>
                            setSDispatchCity(sanitizeLettersOnly(e.target.value, 60))
                          }
                          placeholder="e.g. Mumbai"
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
