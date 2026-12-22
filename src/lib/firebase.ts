'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Custom session token for Mobile / Gmail-Email login held strictly in JS memory
// (never persisted in localStorage or sessionStorage).
let customBearerToken: string | null = null;
let customSessionSnapshot: unknown = null;

type CustomListener = (token: string | null, session: unknown) => void;
const customListeners = new Set<CustomListener>();

function notifyCustomListeners() {
  for (const listener of customListeners) {
    listener(customBearerToken, customSessionSnapshot);
  }
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function getFriendlyAuthError(err: unknown, isHi: boolean): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  const msg =
    err instanceof Error ? err.message : 'Sign-in failed. Please try again.';

  if (
    code === 'auth/popup-closed-by-user' ||
    msg.includes('popup-closed-by-user')
  ) {
    return isHi
      ? 'साइन-इन पॉपअप बंद हो गया। कृपया पुनः प्रयास करें।'
      : 'Sign-in popup was closed. Please try again.';
  }
  if (
    code === 'auth/cancelled-popup-request' ||
    msg.includes('cancelled-popup-request')
  ) {
    return isHi
      ? 'पिछला साइन-इन अनुरोध रद्द कर दिया गया। कृपया दोबारा क्लिक करें।'
      : 'Previous sign-in request was cancelled. Please click again.';
  }
  if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    return isHi
      ? 'इस ब्राउज़र ने Google साइन-इन पॉपअप ब्लॉक कर दिया है। पॉपअप अनुमति दें या मोबाइल नंबर / Gmail से लॉग इन करें।'
      : 'Your browser blocked the Google sign-in popup. Allow popups for this site or sign in with Mobile Number / Gmail below.';
  }
  if (
    code === 'auth/unauthorized-domain' ||
    msg.includes('unauthorized-domain')
  ) {
    return isHi
      ? 'इस डोमेन पर Google साइन-इन स्वीकृत नहीं है। कृपया मोबाइल नंबर / Gmail से लॉग इन करें या Firebase Authorized Domains में यह URL जोड़ें।'
      : 'Google Sign-In is not authorized for this domain yet. Please sign in with Mobile Number / Gmail, or add this URL to Firebase Authentication → Authorized Domains.';
  }
  if (
    code === 'auth/network-request-failed' ||
    msg.includes('network-request-failed')
  ) {
    return isHi
      ? 'नेटवर्क त्रुटि। अपना इंटरनेट कनेक्शन जांचें और पुनः प्रयास करें।'
      : 'Network error while signing in. Check your internet connection and try again.';
  }
  if (
    code === 'auth/web-storage-unsupported' ||
    msg.includes('web-storage-unsupported')
  ) {
    return isHi
      ? 'इस ब्राउज़र में थर्ड-पार्टी स्टोरेज बंद है। कृपया मोबाइल नंबर या Gmail से लॉग इन करें।'
      : 'Browser storage or third-party cookies are blocked. Please sign in with Mobile Number / Gmail instead.';
  }
  if (
    code === 'auth/operation-not-allowed' ||
    msg.includes('operation-not-allowed')
  ) {
    return isHi
      ? 'Firebase में Google साइन-इन चालू नहीं है। कृपया मोबाइल नंबर या Gmail से लॉग इन करें।'
      : 'Google Sign-In is disabled in Firebase Console. Please sign in with Mobile Number / Gmail.';
  }
  return msg;
}

export async function signInWithGoogle() {
  customBearerToken = null;
  customSessionSnapshot = null;
  notifyCustomListeners();
  return signInWithPopup(auth, googleAuthProvider);
}

export async function signInWithCredentials(params: {
  mode: 'login' | 'register';
  method: 'phone' | 'email';
  identifier: string;
  password: string;
  displayName?: string;
}): Promise<unknown> {
  const endpoint =
    params.mode === 'register' ? '/api/auth/register' : '/api/auth/login';

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({
      method: params.method,
      identifier: params.identifier,
      password: params.password,
      displayName: params.displayName,
    }),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string' && data.error
        ? data.error
        : `Authentication failed (${res.status}). Please try again.`
    );
  }

  if (typeof data.token !== 'string' || !data.token) {
    throw new Error('Authentication succeeded without a valid session token.');
  }

  if (auth.currentUser) {
    await signOut(auth);
  }

  customBearerToken = data.token;
  customSessionSnapshot = data.session ?? null;
  notifyCustomListeners();
  return data.session;
}

export function subscribeUnifiedAuth(
  callback: (state: {
    firebaseUser: User | null;
    hasCustomSession: boolean;
    customSession: unknown;
  }) => void
): () => void {
  let latestFirebaseUser: User | null = auth.currentUser;
  let firebaseReady = false;

  const emit = () => {
    if (!firebaseReady && !customBearerToken) return;
    callback({
      firebaseUser: latestFirebaseUser,
      hasCustomSession: Boolean(customBearerToken),
      customSession: customSessionSnapshot,
    });
  };

  const unsubFirebase = onAuthStateChanged(auth, (user) => {
    latestFirebaseUser = user;
    firebaseReady = true;
    emit();
  });

  const customListener: CustomListener = () => {
    firebaseReady = true;
    emit();
  };
  customListeners.add(customListener);

  return () => {
    unsubFirebase();
    customListeners.delete(customListener);
  };
}

export async function logOut() {
  customBearerToken = null;
  customSessionSnapshot = null;
  notifyCustomListeners();
  if (auth.currentUser) {
    await signOut(auth);
  }
}

export async function authFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  let token: string | null = customBearerToken;

  if (!token) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User must be signed in.');
    }
    token = await user.getIdToken();
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers, credentials: 'same-origin' });
}
