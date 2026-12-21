import { User } from '../types/database.ts';
import { NavTab } from '../components/navigation/Sidebar.tsx';

export type LoginPortalTab = 'parent' | 'coach' | 'admin';

export type PostAuthPortal =
  | 'public'
  | 'pending_coach'
  | 'parent_portal'
  | 'coach_portal'
  | 'admin_portal';

export interface LoginTabValidationResult {
  allowed: boolean;
  reason?: 'non_admin' | 'not_registered_as_coach' | 'coach_rejected';
  errorMessage?: string;
}

export function getPreferredRoleForLoginTab(
  tab: LoginPortalTab
): 'parent' | 'head_coach' | undefined {
  if (tab === 'coach') return 'head_coach';
  if (tab === 'parent') return 'parent';
  return undefined;
}

export function isApprovedCoachUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return (
    (user.role === 'head_coach' || user.role === 'assistant_coach') &&
    user.status !== 'rejected'
  );
}

export function isPendingCoachUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(
    user.role === 'parent' &&
      (user.requestedRole === 'head_coach' ||
        user.requestedRole === 'assistant_coach') &&
      user.status === 'pending'
  );
}

export function validateLoginTabAccess(
  user: User,
  loginTab?: LoginPortalTab
): LoginTabValidationResult {
  if (loginTab === 'admin') {
    if (user.role !== 'admin') {
      return {
        allowed: false,
        reason: 'non_admin',
        errorMessage: `Akun Google (${user.email}) belum terdaftar atau tidak memiliki izin akses Administrator. Hanya akun yang telah didaftarkan oleh Super Administrator CFA yang dapat masuk ke portal ini.`,
      };
    }
    return { allowed: true };
  }

  if (loginTab === 'coach') {
    if (
      user.role === 'admin' ||
      isApprovedCoachUser(user) ||
      isPendingCoachUser(user)
    ) {
      return { allowed: true };
    }

    if (
      (user.requestedRole === 'head_coach' ||
        user.requestedRole === 'assistant_coach') &&
      user.status === 'rejected'
    ) {
      return {
        allowed: false,
        reason: 'coach_rejected',
        errorMessage: `Permohonan akun pelatih untuk (${user.email}) belum disetujui atau ditolak oleh Administrator. Silakan hubungi Administrator Akademi untuk informasi lebih lanjut.`,
      };
    }

    return {
      allowed: false,
      reason: 'not_registered_as_coach',
      errorMessage: `Akun Google (${user.email}) belum terdaftar atau belum disetujui sebagai akun Pelatih. Untuk keamanan akses, sesi login melalui tab Pelatih dihentikan. Silakan hubungi Administrator Akademi atau gunakan tab Wali Murid.`,
    };
  }

  return { allowed: true };
}

export function resolvePostAuthPortal(
  user: User | null | undefined
): PostAuthPortal {
  if (!user) return 'public';
  if (isPendingCoachUser(user)) return 'pending_coach';
  if (user.role === 'parent') return 'parent_portal';
  if (user.role === 'head_coach' || user.role === 'assistant_coach') {
    return 'coach_portal';
  }
  if (user.role === 'admin') return 'admin_portal';
  return 'parent_portal';
}

export function getDefaultNavTabForUser(
  user: User | null | undefined,
  requestedUrlTab?: string | null
): NavTab {
  if (!user) return 'dashboard';
  if (user.role === 'parent') return 'parent-dashboard';
  if (user.role === 'admin') {
    if (requestedUrlTab === 'registration' || requestedUrlTab === 'register') {
      return 'registration';
    }
    if (requestedUrlTab === 'verification') {
      return 'verification';
    }
  }
  return 'dashboard';
}
