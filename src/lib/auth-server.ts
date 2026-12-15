import crypto from 'node:crypto';
import { adminAuth } from './firebase-admin.ts';

export type AuthProviderKind = 'google' | 'email' | 'phone';

export interface VerifiedCaller {
  uid: string;
  email?: string;
  phone?: string;
  name?: string;
  picture?: string | null;
  provider: AuthProviderKind;
}

interface CustomTokenPayload {
  uid: string;
  provider: 'email' | 'phone';
  email?: string;
  phone?: string;
  name?: string;
  iat: number;
  exp: number;
}

declare global {
  var _truckbuddySessionSecret: Buffer | undefined;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getSessionSecret(): Buffer {
  const configured = process.env['SESSION_SECRET'];
  if (configured && configured.trim().length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (!global._truckbuddySessionSecret) {
    global._truckbuddySessionSecret = crypto.randomBytes(32);
  }
  return global._truckbuddySessionSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function issueCustomSessionToken(input: {
  uid: string;
  provider: 'email' | 'phone';
  email?: string;
  phone?: string;
  name?: string;
}): string {
  const now = Date.now();
  const payload: CustomTokenPayload = {
    uid: input.uid,
    provider: input.provider,
    email: input.email || undefined,
    phone: input.phone || undefined,
    name: input.name || undefined,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `tb1.${encodedPayload}.${sig}`;
}

export function verifyCustomSessionToken(token: string): VerifiedCaller | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'tb1') {
    return null;
  }
  const [, encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<CustomTokenPayload>;

    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      (parsed.provider !== 'email' && parsed.provider !== 'phone') ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }

    return {
      uid: parsed.uid,
      email: typeof parsed.email === 'string' ? parsed.email : undefined,
      phone: typeof parsed.phone === 'string' ? parsed.phone : undefined,
      name: typeof parsed.name === 'string' ? parsed.name : undefined,
      picture: null,
      provider: parsed.provider,
    };
  } catch {
    return null;
  }
}

export async function verifyBearerRequest(
  req: Request
): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }

  if (token.startsWith('tb1.')) {
    return verifyCustomSessionToken(token);
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email ?? '',
      name: typeof decoded.name === 'string' ? decoded.name : '',
      picture: typeof decoded.picture === 'string' ? decoded.picture : null,
      provider: 'google',
    };
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return null;
  }
}
