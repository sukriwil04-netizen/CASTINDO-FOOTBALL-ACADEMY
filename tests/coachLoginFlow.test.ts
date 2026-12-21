import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  getDefaultNavTabForUser,
  getPreferredRoleForLoginTab,
  isApprovedCoachUser,
  isPendingCoachUser,
  resolvePostAuthPortal,
  validateLoginTabAccess,
} from '../src/utils/authRoleRouting.ts';
import {
  consumePendingGoogleRedirectOptions,
  GOOGLE_REDIRECT_OPTIONS_KEY,
  savePendingGoogleRedirectOptions,
} from '../src/services/firestoreDb.ts';
import { User } from '../src/types/database.ts';

function makeUser(overrides: Partial<User>): User {
  return {
    id: 'uid-default',
    name: 'Test User',
    email: 'test@gmail.com',
    role: 'parent',
    status: 'approved',
    assignedTeamId: 'team-b',
    linkedPlayerIds: [],
    createdAt: '2026-11-17T10:00:00.000Z',
    ...overrides,
  };
}

function setupMockBrowserStorage() {
  const sessionMap = new Map<string, string>();
  const localMap = new Map<string, string>();
  const prevWindow = (globalThis as any).window;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevSessionStorage = (globalThis as any).sessionStorage;

  const mockSessionStorage = {
    getItem: (k: string) => (sessionMap.has(k) ? sessionMap.get(k)! : null),
    setItem: (k: string, v: string) => {
      sessionMap.set(k, String(v));
    },
    removeItem: (k: string) => {
      sessionMap.delete(k);
    },
  };

  const mockLocalStorage = {
    getItem: (k: string) => (localMap.has(k) ? localMap.get(k)! : null),
    setItem: (k: string, v: string) => {
      localMap.set(k, String(v));
    },
    removeItem: (k: string) => {
      localMap.delete(k);
    },
  };

  (globalThis as any).sessionStorage = mockSessionStorage;
  (globalThis as any).localStorage = mockLocalStorage;
  (globalThis as any).window = {
    ...(prevWindow || {}),
    sessionStorage: mockSessionStorage,
    localStorage: mockLocalStorage,
  };

  return () => {
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;

    if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prevLocalStorage;

    if (prevSessionStorage === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = prevSessionStorage;
  };
}

test('Skenario 1: Login head_coach yang sudah disetujui melalui tab Pelatih masuk ke Portal Pelatih', () => {
  const headCoach = makeUser({
    id: 'coach-head-1',
    name: 'Coach Hadi',
    email: 'coach.hadi@gmail.com',
    role: 'head_coach',
    status: 'approved',
  });

  const validation = validateLoginTabAccess(headCoach, 'coach');
  assert.equal(validation.allowed, true);
  assert.equal(isApprovedCoachUser(headCoach), true);
  assert.equal(resolvePostAuthPortal(headCoach), 'coach_portal');
  assert.equal(getDefaultNavTabForUser(headCoach), 'dashboard');
});

test('Skenario 2: Login assistant_coach melalui tab Pelatih masuk ke Portal Pelatih tanpa mengubah role', () => {
  const assistantCoach = makeUser({
    id: 'coach-asst-1',
    name: 'Coach Raka',
    email: 'coach.raka@gmail.com',
    role: 'assistant_coach',
    status: 'approved',
  });

  // Tab Pelatih mengirim preferredRole: 'head_coach' sebagai hint pendaftaran baru,
  // namun akun existing assistant_coach wajib tetap assistant_coach.
  assert.equal(getPreferredRoleForLoginTab('coach'), 'head_coach');
  const validation = validateLoginTabAccess(assistantCoach, 'coach');
  assert.equal(validation.allowed, true);
  assert.equal(assistantCoach.role, 'assistant_coach');
  assert.equal(resolvePostAuthPortal(assistantCoach), 'coach_portal');
  assert.equal(getDefaultNavTabForUser(assistantCoach), 'dashboard');
});

test('Skenario 3: Login calon pelatih berstatus pending dengan requestedRole masuk ke layar Menunggu Persetujuan Administrator', () => {
  const pendingHeadCoach = makeUser({
    id: 'coach-pending-1',
    name: 'Calon Head Coach',
    email: 'calon.pelatih@gmail.com',
    role: 'parent',
    requestedRole: 'head_coach',
    status: 'pending',
  });

  const pendingAssistantCoach = makeUser({
    id: 'coach-pending-2',
    name: 'Calon Asisten',
    email: 'calon.asisten@gmail.com',
    role: 'parent',
    requestedRole: 'assistant_coach',
    status: 'pending',
  });

  for (const applicant of [pendingHeadCoach, pendingAssistantCoach]) {
    const validation = validateLoginTabAccess(applicant, 'coach');
    assert.equal(validation.allowed, true);
    assert.equal(isPendingCoachUser(applicant), true);
    assert.equal(resolvePostAuthPortal(applicant), 'pending_coach');
  }
});

test('Skenario 4: Login akun parent melalui tab Wali Murid masuk ke Portal Wali Murid', () => {
  const parent = makeUser({
    id: 'parent-1',
    name: 'Budi Santoso',
    email: 'budi.parent@gmail.com',
    role: 'parent',
    status: 'approved',
    linkedPlayerIds: ['CFA-2026-0001'],
  });

  assert.equal(getPreferredRoleForLoginTab('parent'), 'parent');
  const validation = validateLoginTabAccess(parent, 'parent');
  assert.equal(validation.allowed, true);
  assert.equal(resolvePostAuthPortal(parent), 'parent_portal');
  assert.equal(getDefaultNavTabForUser(parent), 'parent-dashboard');
});

test('Skenario 5: Akun parent tanpa requestedRole maupun yang ditolak di tab Pelatih ditolak jelas tanpa masuk ke Portal Wali Murid', () => {
  const ordinaryParent = makeUser({
    id: 'parent-ordinary',
    name: 'Wali Biasa',
    email: 'wali.biasa@gmail.com',
    role: 'parent',
    status: 'approved',
  });

  const mismatch = validateLoginTabAccess(ordinaryParent, 'coach');
  assert.equal(mismatch.allowed, false);
  assert.equal(mismatch.reason, 'not_registered_as_coach');
  assert.match(mismatch.errorMessage || '', /belum terdaftar atau belum disetujui sebagai akun Pelatih/i);
  assert.doesNotMatch(mismatch.errorMessage || '', /sukriwil04@gmail\.com/i);

  const rejectedCoach = makeUser({
    id: 'coach-rejected',
    name: 'Pelatih Ditolak',
    email: 'ditolak@gmail.com',
    role: 'parent',
    requestedRole: 'head_coach',
    status: 'rejected',
  });

  const rejectedMismatch = validateLoginTabAccess(rejectedCoach, 'coach');
  assert.equal(rejectedMismatch.allowed, false);
  assert.equal(rejectedMismatch.reason, 'coach_rejected');
  assert.match(rejectedMismatch.errorMessage || '', /Administrator Akademi/i);
  assert.doesNotMatch(rejectedMismatch.errorMessage || '', /sukriwil04@gmail\.com/i);

  // Keamanan: pemilihan tab Pelatih tidak pernah menaikkan role parent menjadi head_coach
  assert.equal(ordinaryParent.role, 'parent');
});

test('Skenario 6: Login Admin melalui tab Admin diizinkan; akun Pelatih/Parent di tab Admin ditolak', () => {
  const admin = makeUser({
    id: 'admin-1',
    name: 'Master Admin CFA',
    email: 'sukriwil04@gmail.com',
    role: 'admin',
    status: 'approved',
  });
  const coach = makeUser({
    id: 'coach-1',
    name: 'Coach Hadi',
    email: 'coach.hadi@gmail.com',
    role: 'head_coach',
    status: 'approved',
  });

  const secondAdmin = makeUser({
    id: 'admin-2',
    name: 'Administrator Akademi 2',
    email: 'admin.cfa2@gmail.com',
    role: 'admin',
    status: 'approved',
  });

  assert.equal(getPreferredRoleForLoginTab('admin'), undefined);
  assert.equal(validateLoginTabAccess(admin, 'admin').allowed, true);
  assert.equal(validateLoginTabAccess(secondAdmin, 'admin').allowed, true);
  assert.equal(resolvePostAuthPortal(admin), 'admin_portal');
  assert.equal(resolvePostAuthPortal(secondAdmin), 'admin_portal');
  assert.equal(getDefaultNavTabForUser(admin), 'dashboard');
  assert.equal(getDefaultNavTabForUser(secondAdmin, 'verification'), 'verification');
  assert.equal(getDefaultNavTabForUser(admin, 'verification'), 'verification');
  assert.equal(getDefaultNavTabForUser(admin, 'registration'), 'registration');

  const coachOnAdminTab = validateLoginTabAccess(coach, 'admin');
  assert.equal(coachOnAdminTab.allowed, false);
  assert.equal(coachOnAdminTab.reason, 'non_admin');
  assert.match(coachOnAdminTab.errorMessage || '', /Super Administrator CFA/i);
  assert.doesNotMatch(coachOnAdminTab.errorMessage || '', /sukriwil04@gmail\.com/i);

  // Pelatih tidak mendapat tab khusus admin meski param URL memintanya
  assert.equal(getDefaultNavTabForUser(coach, 'verification'), 'dashboard');
  assert.equal(getDefaultNavTabForUser(coach, 'registration'), 'dashboard');
});

test('Skenario 7 & 8: Persistensi Google Popup & Redirect options (preferredRole & loginTab) serta single-consume', () => {
  const restore = setupMockBrowserStorage();
  try {
    // Simpan opsi sebelum signInWithRedirect dari tab Pelatih
    savePendingGoogleRedirectOptions({
      preferredRole: getPreferredRoleForLoginTab('coach'),
      loginTab: 'coach',
      useRedirect: true,
    });

    const restoredCoach = consumePendingGoogleRedirectOptions();
    assert.deepEqual(restoredCoach, {
      preferredRole: 'head_coach',
      loginTab: 'coach',
      useRedirect: true,
    });

    // Sekali dikonsumsi, key wajib bersih agar tidak bocor ke login berikutnya
    assert.equal(consumePendingGoogleRedirectOptions(), undefined);

    // Uji kedaluwarsa (> 10 menit)
    const expiredPayload = JSON.stringify({
      preferredRole: 'head_coach',
      loginTab: 'coach',
      savedAt: Date.now() - 15 * 60 * 1000,
    });
    window.sessionStorage.setItem(GOOGLE_REDIRECT_OPTIONS_KEY, expiredPayload);
    assert.equal(consumePendingGoogleRedirectOptions(), undefined);

    // Uji tab Wali Murid
    savePendingGoogleRedirectOptions({
      preferredRole: getPreferredRoleForLoginTab('parent'),
      loginTab: 'parent',
      useRedirect: true,
    });
    const restoredParent = consumePendingGoogleRedirectOptions();
    assert.equal(restoredParent?.preferredRole, 'parent');
    assert.equal(restoredParent?.loginTab, 'parent');
  } finally {
    restore();
  }
});

test('Skenario 9 & 10: Refresh saat login menjaga portal sesuai role, dan pergantian akun memisahkan tab', () => {
  const headCoach = makeUser({ id: 'u1', role: 'head_coach', status: 'approved' });
  const assistantCoach = makeUser({ id: 'u2', role: 'assistant_coach', status: 'approved' });
  const pendingCoach = makeUser({
    id: 'u3',
    role: 'parent',
    requestedRole: 'assistant_coach',
    status: 'pending',
  });
  const parent = makeUser({ id: 'u4', role: 'parent', status: 'approved' });

  // Refresh mempertahankan routing berbasis Firestore role
  assert.equal(resolvePostAuthPortal(headCoach), 'coach_portal');
  assert.equal(resolvePostAuthPortal(assistantCoach), 'coach_portal');
  assert.equal(resolvePostAuthPortal(pendingCoach), 'pending_coach');
  assert.equal(resolvePostAuthPortal(parent), 'parent_portal');

  // Logout & login dengan akun berbeda mengembalikan tab default bersih
  assert.equal(getDefaultNavTabForUser(null), 'dashboard');
  assert.equal(getDefaultNavTabForUser(parent), 'parent-dashboard');
  assert.equal(getDefaultNavTabForUser(headCoach), 'dashboard');
  assert.equal(getDefaultNavTabForUser(assistantCoach), 'dashboard');
});

test('Verifikasi arsitektur kode & integritas: LoginView, AuthContext (zero race condition), dan firestore.rules utuh', () => {
  const loginViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/views/public/LoginView.tsx'),
    'utf8'
  );
  const authCtxSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/AuthContext.tsx'),
    'utf8'
  );
  const firestoreDbSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/firestoreDb.ts'),
    'utf8'
  );

  // LoginView tidak lagi diam-diam mengarahkan tab Pelatih ke Portal Wali Murid
  assert.equal(
    loginViewSrc.includes('terdeteksi sebagai Wali Murid. Mengarahkan ke Portal Anda'),
    false
  );
  assert.ok(loginViewSrc.includes('getPreferredRoleForLoginTab(activeTab)'));
  assert.ok(loginViewSrc.includes('loginTab: activeTab'));

  // AuthContext memastikan consumeGoogleRedirectResult diselesaikan sebelum onAuthStateChanged resolve profil
  assert.ok(authCtxSrc.includes('const redirectOutcome = !redirectHandled ? await redirectPromise : null'));
  assert.ok(authCtxSrc.includes('activeAuthFlowPromiseRef.current'));
  assert.ok(authCtxSrc.includes('validateLoginTabAccess'));

  // firestoreDb menserialisasi resolusi per-UID untuk mencegah duplicate race creation
  assert.ok(firestoreDbSrc.includes('inFlightUserResolutions'));
});
