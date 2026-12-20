import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  FirebaseAuthVerificationError,
  resolveTrustedUserContext,
  VerifiedUserContext,
  verifyFirebaseIdToken,
} from './firebaseAdmin.ts';

export interface AuthDependencies {
  verifyIdToken?: (token: string) => Promise<DecodedIdToken>;
  resolveUserContext?: (
    decoded: DecodedIdToken,
    rawToken?: string
  ) => Promise<VerifiedUserContext>;
}

export type AuthMiddlewareResult =
  | {
      ok: true;
      token: string;
      decoded: DecodedIdToken;
      user: VerifiedUserContext;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    };

/**
 * Extracts strictly the `Authorization: Bearer <token>` header.
 * Ignores x-user-id, x-auth-token, query params, and body identity fields to prevent spoofing.
 */
export function extractBearerToken(
  headers: Record<string, string | string[] | undefined> | undefined
): string | null {
  if (!headers) return null;
  const rawAuth = headers['authorization'] ?? headers['Authorization'];
  const headerValue = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  if (typeof headerValue !== 'string') return null;

  const trimmed = headerValue.trim();
  const match = /^Bearer\s+(.+)$/i.exec(trimmed);
  if (!match || !match[1]) return null;

  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export async function authenticateFirebaseRequest(
  req: { headers?: Record<string, string | string[] | undefined>; auth?: VerifiedUserContext },
  deps: AuthDependencies = {}
): Promise<AuthMiddlewareResult> {
  const token = extractBearerToken(req.headers);
  if (!token) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      error: 'Autentikasi Firebase diperlukan. Kirimkan header Authorization: Bearer <ID Token>.',
    };
  }

  const verifyFn = deps.verifyIdToken ?? verifyFirebaseIdToken;
  const resolveFn = deps.resolveUserContext ?? resolveTrustedUserContext;

  try {
    const decoded = await verifyFn(token);
    if (!decoded?.uid || typeof decoded.uid !== 'string' || !decoded.uid.trim()) {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_TOKEN',
        error: 'Token Firebase tidak memiliki identitas UID yang sah.',
      };
    }
    if (!decoded?.email || !decoded?.email_verified) {
      return {
        ok: false,
        status: 403,
        code: 'EMAIL_NOT_VERIFIED',
        error: 'Email akun Google belum terverifikasi.',
      };
    }

    const user = await resolveFn(decoded, token);

    if (user.status === 'rejected') {
      return {
        ok: false,
        status: 403,
        code: 'ACCOUNT_REJECTED',
        error: 'Akses akun Anda telah ditolak atau dinonaktifkan oleh Administrator.',
      };
    }

    req.auth = user;
    return {
      ok: true,
      token,
      decoded,
      user,
    };
  } catch (err: any) {
    if (err instanceof FirebaseAuthVerificationError) {
      return {
        ok: false,
        status: err.status,
        code: err.code,
        error: err.message,
      };
    }
    return {
      ok: false,
      status: 401,
      code: 'INVALID_TOKEN',
      error: 'Token Firebase tidak valid atau gagal diverifikasi.',
    };
  }
}

export function isAdminAuth(user: VerifiedUserContext | undefined): boolean {
  return Boolean(user && user.role === 'admin' && user.status === 'approved');
}

export function isStaffAuth(user: VerifiedUserContext | undefined): boolean {
  return Boolean(
    user &&
      user.status === 'approved' &&
      (user.role === 'admin' || user.role === 'head_coach' || user.role === 'assistant_coach')
  );
}

export function isHeadCoachOrAdminAuth(user: VerifiedUserContext | undefined): boolean {
  return Boolean(
    user &&
      user.status === 'approved' &&
      (user.role === 'admin' || user.role === 'head_coach')
  );
}

export function isParentAuth(user: VerifiedUserContext | undefined): boolean {
  return !isStaffAuth(user);
}
