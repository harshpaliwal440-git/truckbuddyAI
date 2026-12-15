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
    body: JSON.stringify({
      method: params.method,
      identifier: params.identifier,
      password: params.password,
      displayName: params.displayName,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Authentication failed. Please try again.');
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
  return fetch(input, { ...init, headers });
}
