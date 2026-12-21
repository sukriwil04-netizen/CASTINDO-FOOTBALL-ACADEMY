import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (relPath: string) => fs.readFileSync(path.join(root, relPath), 'utf8');

test('firestore.rules and blueprint support admin, coach, and parent invites', () => {
  const rules = read('firestore.rules');
  const blueprint = JSON.parse(read('firebase-blueprint.json'));

  // Blueprint schema checks
  assert.deepEqual(blueprint.entities.StaffInvite.properties.role.enum, [
    'admin',
    'head_coach',
    'assistant_coach',
    'parent',
  ]);
  assert.ok(blueprint.entities.StaffInvite.properties.phone);
  assert.ok(blueprint.entities.StaffInvite.properties.relationship);
  assert.ok(blueprint.entities.StaffInvite.properties.linkedPlayerIds);
  assert.ok(blueprint.entities.AdminMarker.properties.staffInviteId);

  // Rules checks
  assert.ok(rules.includes("data.role in ['admin', 'head_coach', 'assistant_coach', 'parent']"));
  assert.ok(rules.includes("'phone', 'relationship', 'linkedPlayerIds'"));
  assert.ok(rules.includes("hasMatchingStaffInvite(incoming().staffInviteId, 'admin')"));
  assert.ok(rules.includes("hasMatchingStaffInvite(incoming().staffInviteId, 'parent')"));
  assert.ok(rules.includes('function hasMatchingParentInviteForPlayer(playerId)'));
  assert.ok(rules.includes("incoming().diff(existing()).affectedKeys().hasOnly(['guardianIds', 'updatedAt'])"));
  assert.ok(rules.includes("incoming().role in ['admin', 'head_coach', 'assistant_coach']"));
});

test('firestoreDb supports creating, listing, deleting, and activating invites for all 4 roles', () => {
  const dbSource = read('src/services/firestoreDb.ts');

  assert.ok(dbSource.includes('arrayUnion'));
  assert.ok(dbSource.includes('async deleteStaffInvite(inviteId: string)'));
  assert.ok(dbSource.includes("data.role === 'parent'"));
  assert.ok(dbSource.includes("if (invite.role === 'admin')"));
  assert.ok(dbSource.includes("if (matchedInvite && matchedInvite.role === 'admin')"));
  assert.ok(dbSource.includes("if (matchedInvite && matchedInvite.role === 'parent')"));
  assert.ok(dbSource.includes("guardianIds: arrayUnion(uid)"));
  assert.ok(dbSource.includes("Akun Administrator Utama tidak dapat dihapus."));
});

test('AuthContext exposes deleteStaffInvite and links players when updating existing parent accounts', () => {
  const authSource = read('src/context/AuthContext.tsx');

  assert.ok(authSource.includes('deleteStaffInvite: (inviteId: string) => Promise<boolean>;'));
  assert.ok(authSource.includes('const deleteStaffInvite = async (inviteId: string)'));
  assert.ok(authSource.includes('firestoreDb.linkParentDirect(existing.id, pid, adminName)'));
});

test('AdminCreateAccountModal, UserEditModal, and SettingsView expose Admin, Wali, and Coach account creation', () => {
  const modalSource = read('src/components/users/AdminCreateAccountModal.tsx');
  const editModalSource = read('src/components/users/UserEditModal.tsx');
  const settingsSource = read('src/views/SettingsView.tsx');

  // Create modal checks
  assert.ok(modalSource.includes("key: 'admin'"));
  assert.ok(modalSource.includes("key: 'coach'"));
  assert.ok(modalSource.includes("key: 'parent'"));
  assert.ok(modalSource.includes('Head Coach (Pelatih Utama)'));
  assert.ok(modalSource.includes('Assistant Coach (Asisten Pelatih)'));
  assert.ok(modalSource.includes('Tautkan Atlet / Anak'));
  assert.ok(modalSource.includes('Email Google *'));

  // Edit modal checks
  assert.ok(editModalSource.includes('<option value="parent">Wali Murid / Orang Tua</option>'));
  assert.ok(editModalSource.includes('MASTER_ADMIN_EMAIL'));

  // SettingsView checks
  assert.ok(settingsSource.includes('AdminCreateAccountModal'));
  assert.ok(settingsSource.includes('Buat Akun Baru'));
  assert.ok(settingsSource.includes('userRoleFilter'));
  assert.ok(settingsSource.includes('Batalkan Undangan'));
  assert.ok(settingsSource.includes("'Wali Murid'"));
  assert.ok(settingsSource.includes("'Administrator'"));
});
