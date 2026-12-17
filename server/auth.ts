import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getSetting } from './db.ts';

export const SESSION_COOKIE_NAME = 'midnight_post_session';

export interface SessionPayload {
  unlocked: boolean;
  isWriter: boolean;
  exp: number;
}

async function getSessionSecret(): Promise<string> {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  const dbSecret = await getSetting('session_secret');
  return dbSecret || 'midnight-post-fallback-secret';
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  const secret = await getSessionSecret();
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export async function verifySessionToken(token: string | undefined): Promise<SessionPayload | null> {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const secret = await getSessionSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.unlocked || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const isHttps =
    req.secure ||
    (typeof forwardedProto === 'string' && forwardedProto.toLowerCase().includes('https')) ||
    process.env.NODE_ENV === 'production';

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    maxAge: 1000 * 60 * 60 * 24 * 30, // 30 days
    path: '/',
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const isHttps =
    req.secure ||
    (typeof forwardedProto === 'string' && forwardedProto.toLowerCase().includes('https')) ||
    process.env.NODE_ENV === 'production';

  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    path: '/',
  });
}

export interface AuthedRequest extends Request {
  session?: SessionPayload;
}

export async function requireUnlocked(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = await verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Sanctuary is locked. Please enter the shared passcode.' });
    return;
  }
  req.session = session;
  next();
}

export async function requireWriter(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = await verifySessionToken(token);
  if (!session || !session.isWriter) {
    res.status(403).json({ error: 'Writer Desk PIN is required for this action.' });
    return;
  }
  req.session = session;
  next();
}
