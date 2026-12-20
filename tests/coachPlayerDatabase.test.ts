import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
}

test('1. DashboardView menampilkan Database Pemain untuk Admin dan Pelatih tanpa membocorkan PII wali', () => {
  const dashboardSrc = readProjectFile('src/views/DashboardView.tsx');

  // Hero button Database Pemain tersedia tanpa pembatasan canManagePlayers / isAdmin
  assert.ok(dashboardSrc.includes('Database Pemain ({activePlayers.length})'));

  // Section 3.5 Database Pemain Skuad tersedia untuk Admin & Pelatih
  const squadSectionMatch = dashboardSrc.match(
    /\{\/\* 3\.5 DATABASE PEMAIN SKUAD[\s\S]*?\{\/\* 4\. TRAINING LOAD ANALYTICS/
  );
  assert.ok(squadSectionMatch, 'Section 3.5 Database Pemain Skuad harus ada di DashboardView');
  const squadSection = squadSectionMatch[0];

  assert.ok(squadSection.includes('Database Pemain ({filteredPlayers.length} Atlet)'));
  assert.ok(squadSection.includes('Buka Database Pemain'));
  assert.ok(squadSection.includes("onNavigate('players')"));
  assert.ok(squadSection.includes('Cari nama, ID, posisi...'));

  // Tidak di-gate oleh isAdmin atau canManagePlayers pada blok utama Skuad Akademi Aktif
  assert.equal(squadSection.includes('{isAdmin &&'), false);
  assert.equal(squadSection.includes('{canManagePlayers &&'), false);

  // Tidak membocorkan kontak atau NIK/data sensitif wali murid di preview kartu Dashboard
  assert.equal(squadSection.includes('guardianContact'), false);
  assert.equal(squadSection.includes('guardianName'), false);
});

test('2. AuthContext: role preview pelatih memakai assignedTeamId "all" dan registerCoach default "all"', () => {
  const authCtxSrc = readProjectFile('src/context/AuthContext.tsx');

  // Admin role preview untuk head_coach / assistant_coach memakai assignedTeamId: 'all'
  const previewBlock = authCtxSrc.match(
    /const currentUser: User \| null = actualUser[\s\S]*?: null;/
  )?.[0];
  assert.ok(previewBlock, 'currentUser preview block harus ada');
  assert.ok(
    previewBlock.includes("previewRole === 'head_coach' || previewRole === 'assistant_coach'") &&
      previewBlock.includes("'all'"),
    'Role preview pelatih harus mengatur assignedTeamId ke all agar semua pemain akademi terlihat'
  );

  // registerCoach tidak lagi memaksa default 'team-b'
  const registerCoachBlock = authCtxSrc.match(
    /const registerCoach = async[\s\S]*?isPendingApproval: isPendingCoachUser\(user\),[\s\S]*?\};/
  )?.[0];
  assert.ok(registerCoachBlock, 'registerCoach harus ada');
  assert.ok(registerCoachBlock.includes("assignedTeamId: data.assignedTeamId || 'all'"));
  assert.equal(registerCoachBlock.includes("data.assignedTeamId || 'team-b'"), false);
});

test('3. firestoreDb: default assignedTeamId "all" dan updateUser menyinkronkan /staff/{id} berbasis merged.role', () => {
  const firestoreDbSrc = readProjectFile('src/services/firestoreDb.ts');
  const rulesSrc = readProjectFile('firestore.rules');

  // Rules mendukung '' dan 'all' pada staffHasTeamAccess
  assert.ok(
    rulesSrc.includes(".data.assignedTeamId == ''") &&
      rulesSrc.includes(".data.assignedTeamId == 'all'"),
    'firestore.rules harus mengizinkan akses tim saat assignedTeamId all atau kosong'
  );

  // updateUser mengecek merged.role bukan updates.role agar mutasi assignedTeamId saja tetap sinkron ke /staff/{id}
  const updateUserMatch = firestoreDbSrc.match(
    /async updateUser\([\s\S]*?return normalizeDocData<User>\(fresh\.data\(\)\);[\s\S]*?\}/
  )?.[0];
  assert.ok(updateUserMatch, 'updateUser harus ada di firestoreDb');
  assert.ok(
    updateUserMatch.includes("merged.role === 'head_coach' || merged.role === 'assistant_coach'"),
    'updateUser wajib memeriksa merged.role untuk sinkronisasi koleksi /staff'
  );
  assert.ok(
    updateUserMatch.includes("deleteDoc(doc(db, 'staff', id))"),
    'updateUser harus menghapus dokumen /staff jika user bukan pelatih lagi'
  );
  assert.ok(updateUserMatch.includes("merged.assignedTeamId || 'all'"));

  // Tidak ada default fallback 'team-b' tersisa untuk approve staff
  const approveMatch = firestoreDbSrc.match(
    /async approveCoachUser\([\s\S]*?return normalizeDocData<User>/
  )?.[0];
  assert.ok(approveMatch);
  assert.ok(approveMatch.includes("assignedTeamId || 'all'"));
  assert.equal(approveMatch.includes("'team-b'"), false);
});

test('4. DataContext: menjaga isolasi coachTeamScope sekaligus menyinkronkan selectedTeamId', () => {
  const dataCtxSrc = readProjectFile('src/context/DataContext.tsx');

  // Tetap mempertahankan coachTeamScope & isolasi pemain
  assert.ok(dataCtxSrc.includes('const coachTeamScope = isCoachScopedView'));
  assert.ok(dataCtxSrc.includes("currentUser?.assignedTeamId?.trim() !== 'all'"));
  assert.ok(dataCtxSrc.includes('if (!coachTeamScope) return all;'));
  assert.ok(dataCtxSrc.includes('return all.filter((p) => p && p.teamId === coachTeamScope);'));

  // Menyinkronkan & mereset selectedTeamId saat scope pelatih berubah
  assert.ok(dataCtxSrc.includes('prevCoachScopeRef'));
  assert.ok(dataCtxSrc.includes("setSelectedTeamId('all')"));
});

test('5. Navigation, PlayersView, LoginView, UserEditModal, dan SettingsView konsisten mendukung tim "all" & RBAC Pelatih', () => {
  const sidebarSrc = readProjectFile('src/components/navigation/Sidebar.tsx');
  const headerSrc = readProjectFile('src/components/navigation/Header.tsx');
  const playersSrc = readProjectFile('src/views/PlayersView.tsx');
  const userEditSrc = readProjectFile('src/components/users/UserEditModal.tsx');
  const loginSrc = readProjectFile('src/views/public/LoginView.tsx');
  const settingsSrc = readProjectFile('src/views/SettingsView.tsx');

  // Sidebar: memakai activePlayers/sessions/promotionReviews ter-scope tanpa menu tim horizontal
  assert.ok(sidebarSrc.includes('activePlayers.length'));
  assert.equal(sidebarSrc.includes('TIM ('), false);

  // Header: filter tim mengikuti visibleTeams / coachScopedTeamId
  assert.ok(headerSrc.includes('coachScopedTeamId'));
  assert.ok(headerSrc.includes('visibleTeams'));
  assert.ok(headerSrc.includes('Semua Tim'));

  // PlayersView: menghormati coachScopedTeamId, badge tim dinamis, dan tombol tambah/impor hanya untuk canManagePlayers
  assert.ok(playersSrc.includes('coachScopedTeamId'));
  assert.ok(playersSrc.includes('visibleTeams'));
  assert.ok(playersSrc.includes('canManagePlayers'));
  assert.ok(playersSrc.includes('Muat Ulang Database Pemain'));
  const emptyActionBlock = playersSrc.match(
    /\/\* Empty State \*\/[\s\S]*?<\/div>\s*<\/div>\s*\)\}/
  )?.[0];
  assert.ok(emptyActionBlock, 'Empty state PlayersView harus ada');
  assert.ok(
    emptyActionBlock.includes(') : canManagePlayers ? ('),
    'Tombol Tambah Pemain Baru & Impor CSV di empty state harus digate oleh canManagePlayers'
  );

  // UserEditModal dan LoginView memiliki opsi 'all' (Semua Kelompok Tim (Akademi)), dan SettingsView menampilkan label Semua Tim untuk 'all'
  assert.ok(userEditSrc.includes('<option value="all">Semua Kelompok Tim (Akademi)</option>'));
  assert.ok(loginSrc.includes('<option value="all">Semua Kelompok Tim (Akademi)</option>'));
  assert.ok(settingsSrc.includes("user.assignedTeamId === 'all'"));
  assert.ok(settingsSrc.includes("coach.assignedTeamId === 'all'"));
});
