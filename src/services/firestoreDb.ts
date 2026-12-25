import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { safeStorage } from '../utils/safeStorage.ts';
import { LoginPortalTab } from '../utils/authRoleRouting.ts';
import {
  AcademyDatabase,
  AcademyEvent,
  AttendanceRecord,
  ChildIdentityChangeRequest,
  CoachAttendanceRecord,
  CoachBoard,
  CoachEducationProgress,
  CoachLogbook,
  CoachLogbookActivityType,
  CoachLogbookStatus,
  CoachProfile,
  LtadGoal,
  MatchRecord,
  MotorTest,
  MotorTestResult,
  ParentAuditLog,
  ParentInviteCode,
  ParentLinkRequest,
  Player,
  PlayerRegistration,
  PromotionReview,
  Team,
  TechnicalTacticalEvaluation,
  TrainingLoadRecord,
  TrainingLoadRevisionEntry,
  TrainingSession,
  User,
} from '../types/database.ts';
import { DEFAULT_MOTOR_TESTS, DEFAULT_TEAMS, createEmptyDatabase } from '../utils/initialData.ts';
import { calculateAgeGroup } from '../utils/ageGroup.ts';
import { clampSessionMinutes, normalizeBirthYear } from '../utils/formatters.ts';
import { getWibNowParts, normalizeDateIso } from '../utils/academyAnalytics.ts';
import {
  getCoachAssignmentCategory,
  getExplicitPlayerCategory,
  getPlayerCategoryId,
  getSessionCategoryId,
  isCategoryCoachAssignment,
  isValidSessionCategory,
  isValidSessionCategoryId,
  resolveSessionCategory,
} from '../utils/playerCategories.ts';

export const MASTER_ADMIN_EMAIL = 'sukriwil04@gmail.com';
export const MASTER_ADMIN_NAME = 'Mohammad Wildan Kemal Pasha';
const BATCH_CHUNK_SIZE = 400;
const ALLOWED_IDENTITY_CHANGE_FIELDS = new Set(['fullName', 'birthDate', 'birthPlace', 'gender']);

// =========================================================
// HELPERS & PAYLOAD SANITIZATION
// =========================================================

export function makeSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 32);
  const rand = Math.random().toString(36).substring(2, 8);
  return `${cleanPrefix}-${Date.now()}-${rand}`;
}

export function sanitizeId(raw: string): string {
  return (raw || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || makeSafeId('doc');
}

function truncateStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.length > maxLen ? val.slice(0, maxLen) : val;
}

async function commitSetOpsInChunks(
  collectionName: string,
  items: Array<{ id: string; payload: Record<string, any> }>
): Promise<void> {
  for (let i = 0; i < items.length; i += BATCH_CHUNK_SIZE) {
    const batch = writeBatch(db);
    for (const item of items.slice(i, i + BATCH_CHUNK_SIZE)) {
      batch.set(doc(db, collectionName, item.id), item.payload);
    }
    await batch.commit();
  }
}

async function commitDeleteDocsInChunks(collectionName: string, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += BATCH_CHUNK_SIZE) {
    const batch = writeBatch(db);
    for (const id of ids.slice(i, i + BATCH_CHUNK_SIZE)) {
      batch.delete(doc(db, collectionName, id));
    }
    await batch.commit();
  }
}

export function normalizeDocData<T extends Record<string, any>>(raw: any): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(raw || {})) {
    if (v instanceof Timestamp || (v && typeof v === 'object' && typeof (v as any).toDate === 'function')) {
      out[k] = (v as any).toDate().toISOString();
    } else {
      out[k] = v;
    }
  }
  return out as T;
}

function cleanObject(
  input: Record<string, any>,
  allowedKeys: string[],
  stringLimits: Record<string, number> = {}
): Record<string, any> {
  const result: Record<string, any> = {};
  for (const key of allowedKeys) {
    const val = input[key];
    if (val === undefined) continue;
    if (typeof val === 'string' && stringLimits[key]) {
      result[key] = truncateStr(val, stringLimits[key]);
    } else {
      result[key] = val;
    }
  }
  return result;
}

const USER_KEYS = [
  'id',
  'name',
  'email',
  'role',
  'requestedRole',
  'staffInviteId',
  'status',
  'phone',
  'relationship',
  'assignedTeamId',
  'avatarUrl',
  'linkedPlayerIds',
  'approvedAt',
  'approvedBy',
  'rejectionReason',
  'createdAt',
  'updatedAt',
];

const USER_LIMITS: Record<string, number> = {
  id: 128,
  name: 120,
  email: 160,
  phone: 40,
  relationship: 40,
  assignedTeamId: 64,
  avatarUrl: 300000,
  approvedAt: 64,
  approvedBy: 120,
  rejectionReason: 500,
};

const PLAYER_KEYS = [
  'id',
  'fullName',
  'nickname',
  'photoUrl',
  'birthDate',
  'birthPlace',
  'birthYear',
  'gender',
  'address',
  'school',
  'schoolGrade',
  'joinDate',
  'teamId',
  'playerCategory',
  'jerseyNumber',
  'primaryPosition',
  'secondaryPosition',
  'dominantFoot',
  'playingExperience',
  'previousClub',
  'additionalNotes',
  'parentId',
  'guardianIds',
  'guardianName',
  'guardianContact',
  'guardianRelation',
  'status',
  'coachNotes',
  'coachNotesForParent',
  'parentRecommendations',
  'individualTarget',
  'registrationId',
  'createdAt',
  'updatedAt',
];

const PLAYER_LIMITS: Record<string, number> = {
  id: 128,
  fullName: 120,
  nickname: 60,
  photoUrl: 300000,
  birthDate: 32,
  birthPlace: 100,
  address: 300,
  school: 120,
  schoolGrade: 40,
  joinDate: 32,
  teamId: 64,
  primaryPosition: 80,
  secondaryPosition: 80,
  playingExperience: 120,
  previousClub: 120,
  additionalNotes: 500,
  parentId: 128,
  guardianName: 120,
  guardianContact: 80,
  guardianRelation: 40,
  coachNotes: 1000,
  coachNotesForParent: 1000,
  parentRecommendations: 1000,
  individualTarget: 500,
  registrationId: 128,
};

const REGISTRATION_KEYS = [
  'id',
  'registrationNumber',
  'fullName',
  'nickname',
  'birthPlace',
  'birthDate',
  'birthYear',
  'gender',
  'photoUrl',
  'address',
  'school',
  'schoolGrade',
  'jerseyNumber',
  'primaryPosition',
  'secondaryPosition',
  'dominantFoot',
  'playingExperience',
  'previousClub',
  'parentId',
  'guardianIds',
  'guardianName',
  'guardianContact',
  'guardianRelation',
  'ageGroupCategory',
  'additionalNotes',
  'status',
  'adminNotes',
  'reviewerName',
  'reviewedAt',
  'assignedTeamId',
  'approvedPlayerId',
  'createdAt',
  'updatedAt',
];

function getPlayerGuardianIds(player?: Partial<Player>): string[] {
  const ids = new Set<string>();
  if (player?.parentId) ids.add(player.parentId);
  if (Array.isArray(player?.guardianIds)) {
    player.guardianIds.forEach((gid) => {
      if (typeof gid === 'string' && gid.trim()) ids.add(gid.trim());
    });
  }
  return Array.from(ids).slice(0, 6);
}

const REGISTRATION_LIMITS: Record<string, number> = {
  id: 128,
  registrationNumber: 64,
  fullName: 120,
  nickname: 60,
  birthPlace: 100,
  birthDate: 32,
  photoUrl: 300000,
  address: 300,
  school: 120,
  schoolGrade: 40,
  primaryPosition: 80,
  secondaryPosition: 80,
  playingExperience: 120,
  previousClub: 120,
  parentId: 128,
  guardianName: 120,
  guardianContact: 80,
  guardianRelation: 40,
  ageGroupCategory: 32,
  additionalNotes: 500,
  adminNotes: 500,
  reviewerName: 120,
  reviewedAt: 64,
  assignedTeamId: 64,
  approvedPlayerId: 128,
};

// =========================================================
// BOOTSTRAP TEAMS & MOTOR TESTS
// =========================================================

const CATALOGS_BOOTSTRAPPED_KEY = 'cfa_catalogs_bootstrapped_v1';
let catalogsCheckedThisSession = false;

export async function ensureDefaultCatalogsInFirestore(): Promise<void> {
  if (catalogsCheckedThisSession) return;
  try {
    if (safeStorage.getItem(CATALOGS_BOOTSTRAPPED_KEY) === '1') {
      catalogsCheckedThisSession = true;
      return;
    }

    const teamsSnap = await getDocs(query(collection(db, 'teams'), limit(1)));
    if (teamsSnap.empty) {
      const batch = writeBatch(db);
      for (const team of DEFAULT_TEAMS) {
        batch.set(doc(db, 'teams', team.id), { ...team });
      }
      await batch.commit();
    }

    const testsSnap = await getDocs(query(collection(db, 'motorTests'), limit(1)));
    if (testsSnap.empty) {
      const batch = writeBatch(db);
      for (const test of DEFAULT_MOTOR_TESTS) {
        batch.set(doc(db, 'motorTests', test.id), { ...test });
      }
      await batch.commit();
    }

    catalogsCheckedThisSession = true;
    safeStorage.setItem(CATALOGS_BOOTSTRAPPED_KEY, '1');
  } catch (err) {
    // Non-fatal if non-admin calls catalog read or quota is reached
    console.warn('Catalog bootstrap notice:', err);
  }
}

// =========================================================
// FIREBASE AUTH + USER PROFILE RESOLUTION
// =========================================================

const inFlightUserResolutions = new Map<string, Promise<User>>();

export async function resolveOrCreateUserFromFirebaseAuth(
  fbUser: { uid: string; email: string | null; displayName: string | null; photoURL: string | null },
  options?: {
    preferredRole?: 'parent' | 'head_coach' | 'assistant_coach';
    name?: string;
    phone?: string;
    relationship?: string;
    assignedTeamId?: string;
  }
): Promise<User> {
  const uid = fbUser.uid;
  const email = (fbUser.email || '').trim().toLowerCase();
  if (!email) {
    throw new Error('Akun Google tidak memiliki alamat email yang terverifikasi.');
  }

  const existingInFlight = inFlightUserResolutions.get(uid);
  if (existingInFlight) {
    return existingInFlight;
  }

  const promise = resolveOrCreateUserFromFirebaseAuthInternal(fbUser, options).finally(() => {
    inFlightUserResolutions.delete(uid);
  });
  inFlightUserResolutions.set(uid, promise);
  return promise;
}

async function resolveOrCreateUserFromFirebaseAuthInternal(
  fbUser: { uid: string; email: string | null; displayName: string | null; photoURL: string | null },
  options?: {
    preferredRole?: 'parent' | 'head_coach' | 'assistant_coach';
    name?: string;
    phone?: string;
    relationship?: string;
    assignedTeamId?: string;
  }
): Promise<User> {
  const uid = fbUser.uid;
  const email = (fbUser.email || '').trim().toLowerCase();

  const isMasterAdmin = email === MASTER_ADMIN_EMAIL;
  const userDocRef = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userDocRef);
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    // Do not issue a second doomed read when quota is exhausted or access is denied
    if (
      msg.includes('resource-exhausted') ||
      msg.includes('quota') ||
      msg.includes('permission-denied')
    ) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
    existingSnap = await getDocFromServer(userDocRef);
  }

  // 1. Master Admin always guaranteed admin privileges & marker doc
  if (isMasterAdmin) {
    try {
      const adminMarkerRef = doc(db, 'admins', uid);
      const adminMarkerSnap = await getDoc(adminMarkerRef);
      if (!adminMarkerSnap.exists()) {
        await setDoc(adminMarkerRef, {
          uid,
          email,
          createdAt: serverTimestamp(),
        });
      }

      let needsRefresh = false;
      if (!existingSnap.exists()) {
        const adminPayload = cleanObject(
          {
            id: uid,
            name: MASTER_ADMIN_NAME,
            email,
            role: 'admin',
            status: 'approved',
            assignedTeamId: 'all',
            avatarUrl: fbUser.photoURL || '',
            approvedAt: new Date().toISOString(),
            approvedBy: 'Master Administrator',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          USER_KEYS,
          USER_LIMITS
        );
        await setDoc(userDocRef, adminPayload);
        needsRefresh = true;
      } else {
        const curr = normalizeDocData<User>(existingSnap.data());
        if (curr.role !== 'admin' || curr.status !== 'approved' || curr.name !== MASTER_ADMIN_NAME) {
          await updateDoc(userDocRef, {
            role: 'admin',
            status: 'approved',
            name: MASTER_ADMIN_NAME,
            updatedAt: serverTimestamp(),
          });
          needsRefresh = true;
        }
      }

      await ensureDefaultCatalogsInFirestore();
      if (!needsRefresh && existingSnap.exists()) {
        return normalizeDocData<User>(existingSnap.data());
      }
      const refreshed = await getDoc(userDocRef);
      return normalizeDocData<User>(refreshed.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }

  // 2. Existing user document in Firestore
  if (existingSnap.exists()) {
    const existingUser = normalizeDocData<User>(existingSnap.data());
    // Check if an admin pre-authorized an upgrade or parent child-link invite for this email
    if (existingUser.role !== 'admin') {
      try {
        const invQ = query(collection(db, 'staffInvites'), where('email', '==', email));
        const invSnap = await getDocs(invQ);
        if (!invSnap.empty) {
          const inviteDoc = invSnap.docs[0];
          const invite = inviteDoc.data();
          const inviteDocId = inviteDoc.id;

          if (invite.role === 'admin') {
            const batch = writeBatch(db);
            batch.set(doc(db, 'admins', uid), {
              uid,
              email,
              staffInviteId: inviteDocId,
              createdAt: serverTimestamp(),
            });
            batch.update(userDocRef, {
              role: 'admin',
              requestedRole: '',
              staffInviteId: inviteDocId,
              status: 'approved',
              assignedTeamId: invite.assignedTeamId || 'all',
              approvedAt: new Date().toISOString(),
              approvedBy: 'Undangan Resmi Administrator CFA',
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
            await deleteDoc(doc(db, 'staff', uid)).catch(() => {});
            const refreshedUser = await getDoc(userDocRef);
            return normalizeDocData<User>(refreshedUser.data());
          }

          if (
            existingUser.role === 'parent' &&
            (invite.role === 'head_coach' || invite.role === 'assistant_coach')
          ) {
            const batch = writeBatch(db);
            batch.set(doc(db, 'staff', uid), {
              uid,
              email,
              role: invite.role,
              assignedTeamId: invite.assignedTeamId || 'all',
              staffInviteId: inviteDocId,
              createdAt: serverTimestamp(),
            });
            batch.update(userDocRef, {
              role: invite.role,
              requestedRole: '',
              staffInviteId: inviteDocId,
              status: 'approved',
              assignedTeamId: invite.assignedTeamId || existingUser.assignedTeamId || 'all',
              approvedAt: new Date().toISOString(),
              approvedBy: 'Undangan Resmi Administrator CFA',
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
            const refreshedUser = await getDoc(userDocRef);
            return normalizeDocData<User>(refreshedUser.data());
          }

          if (
            existingUser.role === 'parent' &&
            invite.role === 'parent' &&
            existingUser.staffInviteId !== inviteDocId
          ) {
            const inviteLinkedIds = Array.isArray(invite.linkedPlayerIds)
              ? invite.linkedPlayerIds
                  .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
                  .slice(0, 6)
              : [];
            const updatePayload: Record<string, any> = {
              staffInviteId: inviteDocId,
              updatedAt: serverTimestamp(),
            };
            if (typeof invite.phone === 'string' && invite.phone.trim()) {
              updatePayload.phone = truncateStr(invite.phone.trim(), 40);
            }
            if (typeof invite.relationship === 'string' && invite.relationship.trim()) {
              updatePayload.relationship = truncateStr(invite.relationship.trim(), 40);
            }
            if (inviteLinkedIds.length > 0) {
              updatePayload.linkedPlayerIds = inviteLinkedIds;
            }
            await updateDoc(userDocRef, updatePayload);
            for (const pid of inviteLinkedIds) {
              await updateDoc(doc(db, 'players', pid), {
                guardianIds: arrayUnion(uid),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
            const refreshedUser = await getDoc(userDocRef);
            return normalizeDocData<User>(refreshedUser.data());
          }
        }
      } catch {
        // ignore if no invite or not permitted
      }
    }
    return existingUser;
  }

  // 3. Brand new user signing in via Google — check if Admin pre-authorized an invite
  let matchedInvite: any = null;
  try {
    const invQ = query(collection(db, 'staffInvites'), where('email', '==', email));
    const invSnap = await getDocs(invQ);
    if (!invSnap.empty) {
      matchedInvite = { id: invSnap.docs[0].id, ...invSnap.docs[0].data() };
    }
  } catch {
    // ignore if no invite
  }

  const displayName = truncateStr(
    options?.name?.trim() || fbUser.displayName?.trim() || email.split('@')[0],
    120
  );

  if (matchedInvite && matchedInvite.role === 'admin') {
    try {
      const batch = writeBatch(db);
      const inviteId = matchedInvite.id;

      batch.set(doc(db, 'admins', uid), {
        uid,
        email,
        staffInviteId: inviteId,
        createdAt: serverTimestamp(),
      });

      const userPayload = cleanObject(
        {
          id: uid,
          name: matchedInvite.name || displayName,
          email,
          role: 'admin',
          staffInviteId: inviteId,
          status: 'approved',
          phone: matchedInvite.phone || options?.phone || '',
          assignedTeamId: matchedInvite.assignedTeamId || 'all',
          avatarUrl: fbUser.photoURL || '',
          approvedAt: new Date().toISOString(),
          approvedBy: 'Undangan Resmi Administrator CFA',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        USER_KEYS,
        USER_LIMITS
      );
      batch.set(userDocRef, userPayload);
      await batch.commit();
      const created = await getDoc(userDocRef);
      return normalizeDocData<User>(created.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }
  }

  if (matchedInvite && (matchedInvite.role === 'head_coach' || matchedInvite.role === 'assistant_coach')) {
    try {
      const batch = writeBatch(db);
      const staffRole = matchedInvite.role;
      const inviteId = matchedInvite.id;

      batch.set(doc(db, 'staff', uid), {
        uid,
        email,
        role: staffRole,
        assignedTeamId: matchedInvite.assignedTeamId || 'all',
        staffInviteId: inviteId,
        createdAt: serverTimestamp(),
      });

      const userPayload = cleanObject(
        {
          id: uid,
          name: matchedInvite.name || displayName,
          email,
          role: staffRole,
          staffInviteId: inviteId,
          status: 'approved',
          phone: matchedInvite.phone || options?.phone || '',
          assignedTeamId: matchedInvite.assignedTeamId || 'all',
          avatarUrl: fbUser.photoURL || '',
          approvedAt: new Date().toISOString(),
          approvedBy: 'Undangan Resmi Administrator CFA',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        USER_KEYS,
        USER_LIMITS
      );
      batch.set(userDocRef, userPayload);
      await batch.commit();
      const created = await getDoc(userDocRef);
      return normalizeDocData<User>(created.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }
  }

  if (matchedInvite && matchedInvite.role === 'parent') {
    try {
      const inviteId = matchedInvite.id;
      const inviteLinkedIds = Array.isArray(matchedInvite.linkedPlayerIds)
        ? matchedInvite.linkedPlayerIds
            .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
            .slice(0, 6)
        : [];
      const userPayload = cleanObject(
        {
          id: uid,
          name: matchedInvite.name || displayName,
          email,
          role: 'parent',
          staffInviteId: inviteId,
          status: 'approved',
          phone: matchedInvite.phone || options?.phone || '',
          relationship: matchedInvite.relationship || options?.relationship || 'Wali',
          assignedTeamId: 'all',
          avatarUrl: fbUser.photoURL || '',
          linkedPlayerIds: inviteLinkedIds,
          approvedAt: new Date().toISOString(),
          approvedBy: 'Undangan Resmi Administrator CFA',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        USER_KEYS,
        USER_LIMITS
      );
      await setDoc(userDocRef, userPayload);
      for (const pid of inviteLinkedIds) {
        await updateDoc(doc(db, 'players', pid), {
          guardianIds: arrayUnion(uid),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      const created = await getDoc(userDocRef);
      return normalizeDocData<User>(created.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }
  }

  // 4. Coach application or standard parent account creation (Zero self-assigned privilege)
  const isCoachApplicant =
    options?.preferredRole === 'head_coach' || options?.preferredRole === 'assistant_coach';

  try {
    const newUserPayload = cleanObject(
      {
        id: uid,
        name: displayName,
        email,
        role: 'parent',
        ...(isCoachApplicant ? { requestedRole: options?.preferredRole } : {}),
        status: isCoachApplicant ? 'pending' : 'approved',
        phone: options?.phone || '',
        relationship: options?.relationship || 'Wali',
        assignedTeamId: options?.assignedTeamId || 'all',
        avatarUrl: fbUser.photoURL || '',
        linkedPlayerIds: [],
        ...(isCoachApplicant
          ? {}
          : {
              approvedAt: new Date().toISOString(),
              approvedBy: 'Sistem Registrasi Firebase CFA',
            }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      USER_KEYS,
      USER_LIMITS
    );

    await setDoc(userDocRef, newUserPayload);
    const created = await getDoc(userDocRef);
    return normalizeDocData<User>(created.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }
}

export interface GoogleSignInOptions {
  preferredRole?: 'parent' | 'head_coach' | 'assistant_coach';
  loginTab?: LoginPortalTab;
  name?: string;
  phone?: string;
  relationship?: string;
  assignedTeamId?: string;
  useRedirect?: boolean;
  forRegistration?: boolean;
}

export const GOOGLE_REDIRECT_OPTIONS_KEY = 'cfa_google_redirect_options_v1';
const GOOGLE_REDIRECT_OPTIONS_TTL_MS = 10 * 60 * 1000;

interface StoredRedirectOptions extends GoogleSignInOptions {
  savedAt?: number;
}

export function savePendingGoogleRedirectOptions(options?: GoogleSignInOptions): void {
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify({
    ...(options || {}),
    savedAt: Date.now(),
  } satisfies StoredRedirectOptions);
  try {
    window.sessionStorage?.setItem(GOOGLE_REDIRECT_OPTIONS_KEY, serialized);
  } catch {
    // ignore storage restriction
  }
  try {
    safeStorage.setItem(GOOGLE_REDIRECT_OPTIONS_KEY, serialized);
  } catch {
    // ignore storage restriction
  }
}

export function consumePendingGoogleRedirectOptions(): GoogleSignInOptions | undefined {
  if (typeof window === 'undefined') return undefined;
  let raw: string | null = null;
  try {
    raw = window.sessionStorage?.getItem(GOOGLE_REDIRECT_OPTIONS_KEY) || null;
    window.sessionStorage?.removeItem(GOOGLE_REDIRECT_OPTIONS_KEY);
  } catch {
    // ignore storage restriction
  }
  try {
    const fallbackRaw = safeStorage.getItem(GOOGLE_REDIRECT_OPTIONS_KEY);
    safeStorage.removeItem(GOOGLE_REDIRECT_OPTIONS_KEY);
    if (!raw) raw = fallbackRaw;
  } catch {
    // ignore storage restriction
  }
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as StoredRedirectOptions;
    if (
      typeof parsed.savedAt === 'number' &&
      Date.now() - parsed.savedAt > GOOGLE_REDIRECT_OPTIONS_TTL_MS
    ) {
      return undefined;
    }
    const { savedAt: _ignored, ...cleanOptions } = parsed;
    return cleanOptions;
  } catch {
    return undefined;
  }
}

export async function getCurrentFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch (err) {
    console.warn('Failed to retrieve Firebase ID Token:', err);
    return null;
  }
}

export async function signInWithGoogleFirebase(options?: GoogleSignInOptions): Promise<User> {
  if (options?.useRedirect) {
    savePendingGoogleRedirectOptions(options);
    await signInWithRedirect(auth, googleProvider);
    throw new Error('Mengarahkan ke halaman login Google...');
  }

  try {
    const credential = await signInWithPopup(auth, googleProvider);
    if (!credential.user) {
      throw new Error('Autentikasi Google dibatalkan atau gagal.');
    }
    return resolveOrCreateUserFromFirebaseAuth(credential.user, options);
  } catch (err: any) {
    const code = String(err?.code || '');
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      savePendingGoogleRedirectOptions(options);
      await signInWithRedirect(auth, googleProvider);
      throw new Error('Pop-up diblokir browser. Mengarahkan ke login Google...');
    }
    throw err;
  }
}

export async function consumeGoogleRedirectResult(): Promise<{
  user: User | null;
  firebaseUser: FirebaseUser | null;
  forRegistration: boolean;
  loginTab?: LoginPortalTab;
  error?: unknown;
} | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) {
      consumePendingGoogleRedirectOptions();
      return null;
    }
    const pendingOptions = consumePendingGoogleRedirectOptions();
    if (pendingOptions?.forRegistration) {
      return {
        user: null,
        firebaseUser: result.user,
        forRegistration: true,
        loginTab: pendingOptions.loginTab,
      };
    }
    const resolved = await resolveOrCreateUserFromFirebaseAuth(result.user, pendingOptions);
    return {
      user: resolved,
      firebaseUser: result.user,
      forRegistration: false,
      loginTab: pendingOptions?.loginTab,
    };
  } catch (err) {
    const pendingOptions = consumePendingGoogleRedirectOptions();
    console.warn('Google redirect result notice:', err);
    return {
      user: null,
      firebaseUser: null,
      forRegistration: Boolean(pendingOptions?.forRegistration),
      loginTab: pendingOptions?.loginTab,
      error: err,
    };
  }
}

export async function signOutFirebase(): Promise<void> {
  consumePendingGoogleRedirectOptions();
  try {
    await signOut(auth);
  } catch (err) {
    console.warn('Firebase signOut notice:', err);
  }
}

// =========================================================
// PARENT & ATHLETE REGISTRATION IN FIRESTORE
// =========================================================

export async function registerParentWithAthleteFirestore(input: {
  parent: {
    name: string;
    email?: string;
    phone?: string;
    relationship?: string;
    avatarUrl?: string;
  };
  athletes: Array<{
    fullName: string;
    nickname: string;
    birthDate: string;
    birthPlace?: string;
    gender?: 'Laki-laki' | 'Perempuan';
    photoUrl?: string;
    address?: string;
    school?: string;
    schoolGrade?: string;
    jerseyNumber?: number;
    primaryPosition: string;
    secondaryPosition?: string;
    dominantFoot?: any;
    playingExperience?: string;
    previousClub?: string;
    additionalNotes?: string;
  }>;
}): Promise<{
  user: User;
  player?: Player;
  players: Player[];
  registration: PlayerRegistration;
  registrations: PlayerRegistration[];
}> {
  if (!auth.currentUser) {
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (!credential.user) {
        throw new Error('Silakan hubungkan akun Google Anda untuk menyimpan pendaftaran ke Firebase.');
      }
    } catch (err: any) {
      const code = String(err?.code || '');
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        savePendingGoogleRedirectOptions({ forRegistration: true });
        await signInWithRedirect(auth, googleProvider);
        throw new Error('Pop-up diblokir browser. Mengarahkan ke login Google...');
      }
      throw err;
    }
  }

  const fbUser = auth.currentUser!;
  const uid = fbUser.uid;
  const email = (fbUser.email || input.parent.email || '').trim().toLowerCase();

  if (!input.athletes || input.athletes.length === 0) {
    throw new Error('Minimal 1 data atlet/anak wajib diisi.');
  }
  if (input.athletes.length > 4) {
    throw new Error('Maksimal 4 anak/atlet per akun wali murid.');
  }

  // Ensure user profile exists in Firestore first
  const currentProfile = await resolveOrCreateUserFromFirebaseAuth(fbUser, {
    name: input.parent.name,
    phone: input.parent.phone,
    relationship: input.parent.relationship,
  });

  // Check total quota: linked active players + pending/needs_revision registrations
  const existingLinked = currentProfile.linkedPlayerIds || [];
  let activePendingRegsCount = 0;
  try {
    const existingRegsSnap = await getDocs(
      query(collection(db, 'playerRegistrations'), where('parentId', '==', uid))
    );
    activePendingRegsCount = existingRegsSnap.docs.filter((d) => {
      const st = d.data()?.status;
      return st === 'pending' || st === 'needs_revision';
    }).length;
  } catch {
    activePendingRegsCount = 0;
  }

  const currentTotalCount = existingLinked.length + activePendingRegsCount;
  if (currentTotalCount + input.athletes.length > 4) {
    throw new Error(
      `Batas maksimal 4 anak per akun wali tercapai (terdaftar/menunggu verifikasi: ${currentTotalCount} anak).`
    );
  }

  const nowIso = new Date().toISOString();
  const currentYear = new Date().getFullYear();
  const batch = writeBatch(db);
  const createdRegistrations: PlayerRegistration[] = [];

  for (let i = 0; i < input.athletes.length; i++) {
    const ath = input.athletes[i];
    const birthDateObj = new Date(ath.birthDate);
    const birthYear = !isNaN(birthDateObj.getTime()) ? birthDateObj.getFullYear() : currentYear - 8;
    const ageCalc = calculateAgeGroup(ath.birthDate);
    const recommendedTeamId = ageCalc?.recommendedTeamId || 'team-b';

    const suffix = `${Date.now().toString().slice(-4)}${i}${Math.floor(Math.random() * 90 + 10)}`;
    const regId = `reg-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`;
    const regNumber = `REG-${currentYear}-${suffix}`;

    const fullName = ath.fullName.trim();
    const nickname = ath.nickname.trim() || fullName.split(' ')[0];
    const guardianName = input.parent.name.trim() || currentProfile.name;
    const guardianContact = input.parent.phone?.trim() || email;
    const guardianRelation = input.parent.relationship || 'Wali';

    const regDoc: PlayerRegistration = {
      id: regId,
      registrationNumber: regNumber,
      fullName,
      nickname,
      birthPlace: ath.birthPlace || '',
      birthDate: ath.birthDate,
      birthYear,
      gender: ath.gender || 'Laki-laki',
      photoUrl: ath.photoUrl || '',
      address: ath.address || '',
      school: ath.school || '',
      schoolGrade: ath.schoolGrade || '',
      ...(typeof ath.jerseyNumber === 'number' &&
      Number.isInteger(ath.jerseyNumber) &&
      ath.jerseyNumber >= 1 &&
      ath.jerseyNumber <= 99
        ? { jerseyNumber: ath.jerseyNumber }
        : {}),
      primaryPosition: ath.primaryPosition,
      secondaryPosition: ath.secondaryPosition || '',
      dominantFoot: ath.dominantFoot || 'Kanan',
      playingExperience: ath.playingExperience || '',
      previousClub: ath.previousClub || '',
      parentId: uid,
      guardianIds: [uid],
      guardianName,
      guardianContact,
      guardianRelation,
      ageGroupCategory: ageCalc?.ageGroupCode || 'U-9',
      additionalNotes: ath.additionalNotes || '',
      status: 'pending',
      assignedTeamId: recommendedTeamId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const regPayload = cleanObject(
      {
        ...regDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      REGISTRATION_KEYS,
      REGISTRATION_LIMITS
    );

    const auditId = makeSafeId('audit');
    const auditPayload = {
      id: auditId,
      parentId: uid,
      parentName: truncateStr(guardianName, 120),
      playerId: regId,
      playerName: truncateStr(fullName, 120),
      action: 'SUBMIT_REGISTRATION',
      fieldChanged: 'Pengajuan Pendaftaran Atlet (Menunggu Verifikasi Admin)',
      oldValue: '-',
      newValue: `${fullName} (${regNumber})`,
      timestamp: serverTimestamp(),
      notes: 'Pengajuan pendaftaran dikirim oleh wali murid dan menunggu persetujuan Administrator',
    };

    batch.set(doc(db, 'playerRegistrations', regId), regPayload);
    batch.set(doc(db, 'parentAuditLogs', auditId), auditPayload);

    createdRegistrations.push(regDoc);
  }

  batch.update(doc(db, 'users', uid), {
    name: truncateStr(input.parent.name.trim() || currentProfile.name, 120),
    phone: truncateStr(input.parent.phone?.trim() || currentProfile.phone || '', 40),
    relationship: truncateStr(input.parent.relationship || currentProfile.relationship || 'Wali', 40),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'playerRegistrations');
  }

  const updatedUserSnap = await getDoc(doc(db, 'users', uid));
  const updatedUser = normalizeDocData<User>(updatedUserSnap.data());

  return {
    user: updatedUser,
    players: [],
    registration: createdRegistrations[0],
    registrations: createdRegistrations,
  };
}

// =========================================================
// REAL-TIME MULTI-DEVICE FIRESTORE SUBSCRIPTION
// =========================================================

export function subscribeToFirestoreDatabase(
  currentUser: User,
  onDatabaseUpdate: (dbState: AcademyDatabase) => void,
  onSyncError: (err: Error) => void
): () => void {
  const uid = auth.currentUser?.uid || currentUser.id;
  const isAdminUser = currentUser.role === 'admin';
  const isCoachUser =
    currentUser.role === 'head_coach' || currentUser.role === 'assistant_coach';
  const coachTeamId = (currentUser.assignedTeamId || '').trim();
  const coachAssignedCategory = getCoachAssignmentCategory(coachTeamId);
  const isCategoryScopedCoach =
    !isAdminUser && isCoachUser && isCategoryCoachAssignment(coachTeamId);
  const isLegacyTeamScopedCoach =
    !isAdminUser && isCoachUser && Boolean(coachTeamId) && coachTeamId !== 'all' && !isCategoryScopedCoach;
  const isTeamScopedCoach = isCategoryScopedCoach || isLegacyTeamScopedCoach;

  let currentState: AcademyDatabase = createEmptyDatabase();
  const unsubscribes: Unsubscribe[] = [];
  let teamChildUnsubs: Unsubscribe[] = [];

  const emit = () => {
    onDatabaseUpdate({
      ...currentState,
      meta: {
        ...currentState.meta,
        lastUpdated: new Date().toISOString(),
        version: 'firebase-2.0',
        adminSetupCompleted: true,
      },
    });
  };

  const attachCollection = <T extends Record<string, any>>(
    path: string,
    q: any,
    assign: (items: T[]) => void
  ) => {
    const unsub = onSnapshot(
      q,
      (snapshot: any) => {
        const items: T[] = snapshot.docs.map((d: any) =>
          normalizeDocData<T>({ id: d.id, ...d.data() })
        );
        assign(items);
        emit();
      },
      (err: any) => {
        console.warn(`[Firestore Sync] Listener warning on ${path}:`, err?.message);
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch (wrappedErr: any) {
          onSyncError(wrappedErr);
        }
      }
    );
    unsubscribes.push(unsub);
  };

  const attachDualParentCollection = <T extends { id: string }>(
    colName: string,
    primaryQuery: any,
    secondaryQuery: any,
    assign: (items: T[]) => void
  ) => {
    let primaryItems: T[] = [];
    let secondaryItems: T[] = [];
    const mergeAndEmit = () => {
      const merged = new Map<string, T>();
      primaryItems.forEach((item) => merged.set(item.id, item));
      secondaryItems.forEach((item) => merged.set(item.id, item));
      assign(Array.from(merged.values()));
      emit();
    };

    const u1 = onSnapshot(
      primaryQuery,
      (snapshot: any) => {
        primaryItems = snapshot.docs.map((d: any) =>
          normalizeDocData<T>({ id: d.id, ...d.data() })
        );
        mergeAndEmit();
      },
      (err: any) => {
        console.warn(`[Firestore Sync] Listener warning on ${colName}:`, err?.message);
        try {
          handleFirestoreError(err, OperationType.LIST, colName);
        } catch (wrappedErr: any) {
          onSyncError(wrappedErr);
        }
      }
    );
    unsubscribes.push(u1);

    const u2 = onSnapshot(
      secondaryQuery,
      (snapshot: any) => {
        secondaryItems = snapshot.docs.map((d: any) =>
          normalizeDocData<T>({ id: d.id, ...d.data() })
        );
        mergeAndEmit();
      },
      (err: any) => {
        // Non-fatal: avoids blocking parents if composite index for guardianIds + publishedToParents is absent
        console.warn(`[Firestore Sync] Optional multi-guardian listener skipped on ${colName}:`, err?.code || err?.message);
      }
    );
    unsubscribes.push(u2);
  };

  // Catalogs readable by all authenticated users
  attachCollection<Team>('teams', collection(db, 'teams'), (items) => {
    currentState.teams = items.length > 0 ? items : [...DEFAULT_TEAMS];
  });
  attachCollection<MotorTest>('motorTests', collection(db, 'motorTests'), (items) => {
    currentState.motorTests = items.length > 0 ? items : [...DEFAULT_MOTOR_TESTS];
  });
  attachCollection<TrainingSession>(
    'trainingSessions',
    isCategoryScopedCoach
      ? query(
          collection(db, 'trainingSessions'),
          where('playerCategoryId', 'in', [coachTeamId, 'ALL'])
        )
      : isLegacyTeamScopedCoach
      ? query(collection(db, 'trainingSessions'), where('teamId', 'in', [coachTeamId, 'all']))
      : collection(db, 'trainingSessions'),
    (items) => {
      currentState.trainingSessions = items;
    }
  );
  attachCollection<MatchRecord>(
    'matches',
    isTeamScopedCoach
      ? query(collection(db, 'matches'), where('teamId', 'in', [coachTeamId, 'all']))
      : collection(db, 'matches'),
    (items) => {
      currentState.matches = items;
    }
  );
  attachCollection<AcademyEvent>(
    'academyEvents',
    isTeamScopedCoach
      ? query(collection(db, 'academyEvents'), where('teamId', 'in', [coachTeamId, 'all']))
      : collection(db, 'academyEvents'),
    (items) => {
      currentState.academyEvents = items;
    }
  );

  if (isAdminUser || isCoachUser) {
    attachCollection<CoachProfile>('coachProfiles', collection(db, 'coachProfiles'), (items) => {
      currentState.coachProfiles = items;
    });
    attachCollection<CoachAttendanceRecord>(
      'coachAttendances',
      isAdminUser
        ? collection(db, 'coachAttendances')
        : query(collection(db, 'coachAttendances'), where('coachId', '==', uid)),
      (items) => {
        currentState.coachAttendances = items;
      }
    );
    attachCollection<CoachEducationProgress>(
      'coachEducationProgress',
      isAdminUser
        ? collection(db, 'coachEducationProgress')
        : query(collection(db, 'coachEducationProgress'), where('userId', '==', uid)),
      (items) => {
        currentState.coachEducationProgress = items;
      }
    );
    attachCollection<CoachBoard>(
      'coachBoards',
      isTeamScopedCoach
        ? query(collection(db, 'coachBoards'), where('teamId', 'in', [coachTeamId, 'all']))
        : collection(db, 'coachBoards'),
      (items) => {
        currentState.coachBoards = items;
      }
    );
    attachCollection<CoachLogbook>(
      'coachLogbooks',
      isAdminUser
        ? collection(db, 'coachLogbooks')
        : query(collection(db, 'coachLogbooks'), where('coachId', '==', uid)),
      (items) => {
        currentState.coachLogbooks = items;
      }
    );
  }

  if (isAdminUser || isCoachUser) {
    if (isTeamScopedCoach) {
      let lastPlayerIdsKey = '';
      const rebuildTeamScopedChildListeners = (playerIds: string[]) => {
        const sortedIds = Array.from(new Set(playerIds.filter(Boolean))).sort();
        const key = sortedIds.join(',');
        if (key === lastPlayerIdsKey) return;
        lastPlayerIdsKey = key;

        teamChildUnsubs.forEach((u) => {
          try {
            u();
          } catch {
            // ignore
          }
        });
        teamChildUnsubs = [];

        if (sortedIds.length === 0) {
          currentState.attendanceRecords = [];
          currentState.trainingLoadRecords = [];
          currentState.evaluations = [];
          currentState.motorTestResults = [];
          currentState.ltadGoals = [];
          currentState.promotionReviews = [];
          emit();
          return;
        }

        const chunks: string[][] = [];
        for (let i = 0; i < sortedIds.length; i += 30) {
          chunks.push(sortedIds.slice(i, i + 30));
        }

        const attachChunkedPlayerCol = <T extends { id: string }>(
          colName: string,
          assign: (items: T[]) => void
        ) => {
          const chunkResults = new Map<number, T[]>();
          chunks.forEach((chunk, chunkIdx) => {
            const unsub = onSnapshot(
              query(collection(db, colName), where('playerId', 'in', chunk)),
              (snapshot: any) => {
                chunkResults.set(
                  chunkIdx,
                  snapshot.docs.map((d: any) => normalizeDocData<T>({ id: d.id, ...d.data() }))
                );
                const merged = new Map<string, T>();
                chunkResults.forEach((arr) => arr.forEach((item) => merged.set(item.id, item)));
                assign(Array.from(merged.values()));
                emit();
              },
              (err: any) => {
                console.warn(`[Firestore Sync] Team-scoped listener warning on ${colName}:`, err?.message);
                try {
                  handleFirestoreError(err, OperationType.LIST, colName);
                } catch (wrappedErr: any) {
                  onSyncError(wrappedErr);
                }
              }
            );
            teamChildUnsubs.push(unsub);
          });
        };

        attachChunkedPlayerCol<AttendanceRecord>('attendanceRecords', (items) => {
          currentState.attendanceRecords = items;
        });
        attachChunkedPlayerCol<TrainingLoadRecord>('trainingLoadRecords', (items) => {
          currentState.trainingLoadRecords = items;
        });
        attachChunkedPlayerCol<TechnicalTacticalEvaluation>('evaluations', (items) => {
          currentState.evaluations = items;
        });
        attachChunkedPlayerCol<MotorTestResult>('motorTestResults', (items) => {
          currentState.motorTestResults = items;
        });
        attachChunkedPlayerCol<LtadGoal>('ltadGoals', (items) => {
          currentState.ltadGoals = items;
        });
        attachChunkedPlayerCol<PromotionReview>('promotionReviews', (items) => {
          currentState.promotionReviews = items;
        });
      };

      attachCollection<Player>(
        'players',
        isCategoryScopedCoach && coachAssignedCategory
          ? query(collection(db, 'players'), where('playerCategory', '==', coachAssignedCategory))
          : query(collection(db, 'players'), where('teamId', '==', coachTeamId)),
        (items) => {
          currentState.players = items;
          rebuildTeamScopedChildListeners(items.map((p) => p.id));
        }
      );
    } else {
      // Admin or academy-wide coach ('all')
      attachCollection<Player>('players', collection(db, 'players'), (items) => {
        currentState.players = items;
      });
      attachCollection<AttendanceRecord>('attendanceRecords', collection(db, 'attendanceRecords'), (items) => {
        currentState.attendanceRecords = items;
      });
      attachCollection<TrainingLoadRecord>('trainingLoadRecords', collection(db, 'trainingLoadRecords'), (items) => {
        currentState.trainingLoadRecords = items;
      });
      attachCollection<TechnicalTacticalEvaluation>('evaluations', collection(db, 'evaluations'), (items) => {
        currentState.evaluations = items;
      });
      attachCollection<MotorTestResult>('motorTestResults', collection(db, 'motorTestResults'), (items) => {
        currentState.motorTestResults = items;
      });
      attachCollection<LtadGoal>('ltadGoals', collection(db, 'ltadGoals'), (items) => {
        currentState.ltadGoals = items;
      });
      attachCollection<PromotionReview>('promotionReviews', collection(db, 'promotionReviews'), (items) => {
        currentState.promotionReviews = items;
      });
    }

    if (isAdminUser) {
      // Strictly Administrator-only PII & Governance collections
      attachCollection<User>('users', collection(db, 'users'), (items) => {
        currentState.users = items;
      });
      attachCollection<PlayerRegistration>('playerRegistrations', collection(db, 'playerRegistrations'), (items) => {
        currentState.playerRegistrations = items;
      });
      attachCollection<ParentInviteCode>('parentInviteCodes', collection(db, 'parentInviteCodes'), (items) => {
        currentState.parentInviteCodes = items;
      });
      attachCollection<ParentLinkRequest>('parentLinkRequests', collection(db, 'parentLinkRequests'), (items) => {
        currentState.parentLinkRequests = items;
      });
      attachCollection<ChildIdentityChangeRequest>(
        'childIdentityChangeRequests',
        collection(db, 'childIdentityChangeRequests'),
        (items) => {
          currentState.childIdentityChangeRequests = items;
        }
      );
      attachCollection<ParentAuditLog>('parentAuditLogs', collection(db, 'parentAuditLogs'), (items) => {
        currentState.parentAuditLogs = items;
      });
    } else {
      // Coach reads only their own profile doc for privacy
      const userUnsub = onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            currentState.users = [normalizeDocData<User>({ id: snap.id, ...snap.data() })];
            emit();
          }
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, `users/${uid}`);
          } catch (wrappedErr: any) {
            onSyncError(wrappedErr);
          }
        }
      );
      unsubscribes.push(userUnsub);
    }
  } else {
    // Parent strict scoped real-time sync matching Firestore rules (primary parentId + multi-wali guardianIds)
    const userUnsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          currentState.users = [normalizeDocData<User>({ id: snap.id, ...snap.data() })];
          emit();
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        } catch (wrappedErr: any) {
          onSyncError(wrappedErr);
        }
      }
    );
    unsubscribes.push(userUnsub);

    attachDualParentCollection<Player>(
      'players',
      query(collection(db, 'players'), where('parentId', '==', uid)),
      query(collection(db, 'players'), where('guardianIds', 'array-contains', uid)),
      (items) => {
        currentState.players = items;
      }
    );
    attachDualParentCollection<PlayerRegistration>(
      'playerRegistrations',
      query(collection(db, 'playerRegistrations'), where('parentId', '==', uid)),
      query(collection(db, 'playerRegistrations'), where('guardianIds', 'array-contains', uid)),
      (items) => {
        currentState.playerRegistrations = items;
      }
    );
    attachDualParentCollection<AttendanceRecord>(
      'attendanceRecords',
      query(collection(db, 'attendanceRecords'), where('parentId', '==', uid)),
      query(collection(db, 'attendanceRecords'), where('guardianIds', 'array-contains', uid)),
      (items) => {
        currentState.attendanceRecords = items;
      }
    );
    attachDualParentCollection<TrainingLoadRecord>(
      'trainingLoadRecords',
      query(collection(db, 'trainingLoadRecords'), where('parentId', '==', uid)),
      query(collection(db, 'trainingLoadRecords'), where('guardianIds', 'array-contains', uid)),
      (items) => {
        currentState.trainingLoadRecords = items;
      }
    );
    attachDualParentCollection<TechnicalTacticalEvaluation>(
      'evaluations',
      query(
        collection(db, 'evaluations'),
        where('parentId', '==', uid),
        where('publishedToParents', '==', true)
      ),
      query(
        collection(db, 'evaluations'),
        where('guardianIds', 'array-contains', uid),
        where('publishedToParents', '==', true)
      ),
      (items) => {
        currentState.evaluations = items;
      }
    );
    attachDualParentCollection<MotorTestResult>(
      'motorTestResults',
      query(
        collection(db, 'motorTestResults'),
        where('parentId', '==', uid),
        where('publishedToParents', '==', true)
      ),
      query(
        collection(db, 'motorTestResults'),
        where('guardianIds', 'array-contains', uid),
        where('publishedToParents', '==', true)
      ),
      (items) => {
        currentState.motorTestResults = items;
      }
    );
    attachDualParentCollection<LtadGoal>(
      'ltadGoals',
      query(
        collection(db, 'ltadGoals'),
        where('parentId', '==', uid),
        where('publishedToParents', '==', true)
      ),
      query(
        collection(db, 'ltadGoals'),
        where('guardianIds', 'array-contains', uid),
        where('publishedToParents', '==', true)
      ),
      (items) => {
        currentState.ltadGoals = items;
      }
    );
    attachCollection<ParentLinkRequest>(
      'parentLinkRequests',
      query(collection(db, 'parentLinkRequests'), where('parentId', '==', uid)),
      (items) => {
        currentState.parentLinkRequests = items;
      }
    );
    attachCollection<ChildIdentityChangeRequest>(
      'childIdentityChangeRequests',
      query(collection(db, 'childIdentityChangeRequests'), where('parentId', '==', uid)),
      (items) => {
        currentState.childIdentityChangeRequests = items;
      }
    );
    attachCollection<ParentAuditLog>(
      'parentAuditLogs',
      query(collection(db, 'parentAuditLogs'), where('parentId', '==', uid)),
      (items) => {
        currentState.parentAuditLogs = items;
      }
    );
  }

  return () => {
    unsubscribes.forEach((u) => {
      try {
        u();
      } catch {
        // ignore unsubscribe error
      }
    });
    teamChildUnsubs.forEach((u) => {
      try {
        u();
      } catch {
        // ignore unsubscribe error
      }
    });
  };
}

// =========================================================
// FIRESTORE CRUD MUTATORS
// =========================================================

export const firestoreDb = {
  // --- Users & Staff Approvals ---
  async getUsers(): Promise<User[]> {
    try {
      const snap = await getDocs(collection(db, 'users'));
      return snap.docs.map((d) => normalizeDocData<User>({ id: d.id, ...d.data() }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    }
  },

  async getStaffInvites(): Promise<User[]> {
    try {
      const snap = await getDocs(collection(db, 'staffInvites'));
      return snap.docs.map((d) => {
        const data = normalizeDocData<any>(d.data());
        return {
          id: data.id || d.id,
          name: data.name || 'Undangan Akun',
          email: data.email || '',
          role: data.role || 'head_coach',
          assignedTeamId: data.assignedTeamId || 'all',
          phone: data.phone || '',
          relationship: data.relationship || '',
          linkedPlayerIds: Array.isArray(data.linkedPlayerIds) ? data.linkedPlayerIds : [],
          status: 'approved',
          staffInviteId: d.id,
          createdAt: data.createdAt,
        } as User;
      });
    } catch {
      return [];
    }
  },

  async createStaffInvite(data: Partial<User>): Promise<User> {
    const email = (data.email || '').trim().toLowerCase();
    const name = (data.name || '').trim();
    if (!email || !name) {
      throw new Error('Nama lengkap dan email Google wajib diisi.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Format alamat email tidak valid.');
    }
    const role: User['role'] =
      data.role === 'admin' ||
      data.role === 'head_coach' ||
      data.role === 'assistant_coach' ||
      data.role === 'parent'
        ? data.role
        : 'head_coach';

    const callerIsMasterAdmin =
      (auth.currentUser?.email || '').trim().toLowerCase() === MASTER_ADMIN_EMAIL;
    if (role === 'admin' && !callerIsMasterAdmin) {
      throw new Error(
        'Hanya Super Administrator yang dapat mendaftarkan akun Administrator baru.'
      );
    }

    const sanitizedLinkedPlayerIds =
      role === 'parent' && Array.isArray(data.linkedPlayerIds)
        ? Array.from(
            new Set(
              data.linkedPlayerIds
                .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
                .map((id) => sanitizeId(id.trim()))
            )
          ).slice(0, 6)
        : [];

    // Reuse existing invite ID for same email so we avoid duplicate pending invites
    let inviteId = makeSafeId('inv');
    try {
      const existingSnap = await getDocs(
        query(collection(db, 'staffInvites'), where('email', '==', email))
      );
      if (!existingSnap.empty) {
        inviteId = existingSnap.docs[0].id;
      }
    } catch {
      // proceed with new ID
    }

    const payload: Record<string, any> = {
      id: inviteId,
      email: truncateStr(email, 160),
      name: truncateStr(name, 120),
      role,
      assignedTeamId: truncateStr(role === 'parent' ? 'all' : data.assignedTeamId || 'all', 64),
      createdByUid: auth.currentUser?.uid || 'admin',
      createdAt: serverTimestamp(),
    };
    if (data.phone && data.phone.trim()) {
      payload.phone = truncateStr(data.phone.trim(), 40);
    }
    if (role === 'parent' && data.relationship && data.relationship.trim()) {
      payload.relationship = truncateStr(data.relationship.trim(), 40);
    }
    if (role === 'parent' && sanitizedLinkedPlayerIds.length > 0) {
      payload.linkedPlayerIds = sanitizedLinkedPlayerIds;
    }

    try {
      await setDoc(doc(db, 'staffInvites', inviteId), payload);
      return {
        id: inviteId,
        name: payload.name,
        email: payload.email,
        role,
        assignedTeamId: payload.assignedTeamId,
        phone: payload.phone || '',
        relationship: payload.relationship || '',
        linkedPlayerIds: sanitizedLinkedPlayerIds,
        status: 'approved',
        staffInviteId: inviteId,
        createdAt: new Date().toISOString(),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `staffInvites/${inviteId}`);
    }
  },

  async deleteStaffInvite(inviteId: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'staffInvites', inviteId));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `staffInvites/${inviteId}`);
    }
  },

  async approveCoachUser(userId: string, role: 'head_coach' | 'assistant_coach' = 'head_coach', adminName = 'Administrator'): Promise<User> {
    try {
      const userSnap = await getDoc(doc(db, 'users', userId));
      if (!userSnap.exists()) throw new Error('Akun pengguna tidak ditemukan di Firestore.');
      const userData = normalizeDocData<User>(userSnap.data());

      const batch = writeBatch(db);
      batch.set(doc(db, 'staff', userId), {
        uid: userId,
        email: truncateStr((userData.email || '').toLowerCase(), 160),
        role,
        assignedTeamId: truncateStr(userData.assignedTeamId || 'all', 64),
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', userId), {
        role,
        requestedRole: '',
        status: 'approved',
        approvedAt: new Date().toISOString(),
        approvedBy: truncateStr(adminName, 120),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      const updatedSnap = await getDoc(doc(db, 'users', userId));
      return normalizeDocData<User>(updatedSnap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    }
  },

  async rejectCoachUser(userId: string, reason = 'Ditolak oleh Administrator'): Promise<User> {
    try {
      await updateDoc(doc(db, 'users', userId), {
        status: 'rejected',
        rejectionReason: truncateStr(reason, 500),
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(doc(db, 'users', userId));
      return normalizeDocData<User>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    }
  },

  async updateUser(id: string, updates: Partial<User>): Promise<User> {
    try {
      const ref = doc(db, 'users', id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        throw new Error('Akun pengguna tidak ditemukan.');
      }
      const existing = normalizeDocData<User>(snap.data());
      const isTargetMasterAdmin =
        (existing.email || '').trim().toLowerCase() === MASTER_ADMIN_EMAIL;
      const callerIsMasterAdmin =
        (auth.currentUser?.email || '').trim().toLowerCase() === MASTER_ADMIN_EMAIL;

      const safeUpdates: Partial<User> = isTargetMasterAdmin
        ? { ...updates, role: 'admin', status: 'approved' }
        : updates;

      if (
        !callerIsMasterAdmin &&
        safeUpdates.role !== undefined &&
        safeUpdates.role !== existing.role &&
        (safeUpdates.role === 'admin' || existing.role === 'admin')
      ) {
        throw new Error(
          'Hanya Super Administrator yang dapat memberikan atau mencabut hak akses Administrator.'
        );
      }

      const merged = cleanObject(
        {
          ...existing,
          ...safeUpdates,
          updatedAt: serverTimestamp(),
        },
        USER_KEYS,
        USER_LIMITS
      );
      delete merged.createdAt;
      await updateDoc(ref, merged);

      const targetEmail = truncateStr((merged.email || existing.email || '').toLowerCase(), 160);

      // Keep /staff/{id} and /admins/{id} in sync whenever role or assignedTeamId is updated
      if (merged.role === 'head_coach' || merged.role === 'assistant_coach') {
        await setDoc(doc(db, 'staff', id), {
          uid: id,
          email: targetEmail,
          role: merged.role,
          assignedTeamId: truncateStr(merged.assignedTeamId || 'all', 64),
          createdAt: serverTimestamp(),
        });
        if (callerIsMasterAdmin && !isTargetMasterAdmin) {
          await deleteDoc(doc(db, 'admins', id)).catch(() => {});
        }
      } else if (merged.role === 'admin') {
        await deleteDoc(doc(db, 'staff', id)).catch(() => {});
        if (callerIsMasterAdmin) {
          await setDoc(
            doc(db, 'admins', id),
            {
              uid: id,
              email: targetEmail,
              createdAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      } else if (merged.role === 'parent') {
        await deleteDoc(doc(db, 'staff', id)).catch(() => {});
        if (callerIsMasterAdmin && !isTargetMasterAdmin) {
          await deleteDoc(doc(db, 'admins', id)).catch(() => {});
        }
      }

      // Keep /coachProfiles/{id} assignment in sync if a profile document exists for this user
      if (safeUpdates.assignedTeamId !== undefined) {
        const cpRef = doc(db, 'coachProfiles', id);
        await getDoc(cpRef)
          .then(async (cpSnap) => {
            if (cpSnap.exists()) {
              await updateDoc(cpRef, {
                assignedTeamId: truncateStr(merged.assignedTeamId || 'all', 64),
                updatedAt: serverTimestamp(),
              });
            }
          })
          .catch(() => {});
      }

      const fresh = await getDoc(ref);
      return normalizeDocData<User>(fresh.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${id}`);
    }
  },

  async deleteUser(id: string): Promise<boolean> {
    try {
      const snap = await getDoc(doc(db, 'users', id));
      if (snap.exists()) {
        const existing = normalizeDocData<User>(snap.data());
        if ((existing.email || '').trim().toLowerCase() === MASTER_ADMIN_EMAIL) {
          throw new Error('Akun Administrator Utama tidak dapat dihapus.');
        }
      }
      await deleteDoc(doc(db, 'users', id));
      await deleteDoc(doc(db, 'staff', id)).catch(() => {});
      const callerIsMasterAdmin =
        (auth.currentUser?.email || '').trim().toLowerCase() === MASTER_ADMIN_EMAIL;
      if (callerIsMasterAdmin) {
        await deleteDoc(doc(db, 'admins', id)).catch(() => {});
      }
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${id}`);
    }
  },

  // --- Players ---
  async createPlayer(p: Partial<Player>, existingPlayers: Player[]): Promise<Player> {
    const year = new Date().getFullYear();
    const existingNums = existingPlayers
      .map((pl) => {
        const parts = (pl.id || '').split('-');
        return parseInt(parts[parts.length - 1], 10) || 0;
      })
      .filter((n) => !isNaN(n));
    const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;
    const playerId = p.id ? sanitizeId(p.id) : `CFA-${year}-${String(nextNum).padStart(3, '0')}`;

    const birthYear = normalizeBirthYear(p.birthDate, p.birthYear);
    const nowIso = new Date().toISOString();

    const fullObj: Record<string, any> = {
      id: playerId,
      fullName: p.fullName || 'Pemain Baru',
      nickname: p.nickname || (p.fullName ? p.fullName.split(' ')[0] : 'Pemain'),
      photoUrl: p.photoUrl || '',
      birthDate: p.birthDate || `${birthYear}-01-01`,
      birthPlace: p.birthPlace || '',
      birthYear,
      gender: p.gender || 'Laki-laki',
      address: p.address || '',
      school: p.school || '',
      schoolGrade: p.schoolGrade || '',
      joinDate: p.joinDate || nowIso.split('T')[0],
      teamId: p.teamId || 'team-b',
      ...(p.playerCategory &&
      ['PRO', 'RISING', 'JUNIOR', 'BEGINNER'].includes(p.playerCategory)
        ? { playerCategory: p.playerCategory }
        : {}),
      jerseyNumber: typeof p.jerseyNumber === 'number' ? p.jerseyNumber : undefined,
      primaryPosition: p.primaryPosition || 'Gelandang Tengah (Central Midfield)',
      secondaryPosition: p.secondaryPosition || '',
      dominantFoot: p.dominantFoot || 'Kanan',
      playingExperience: p.playingExperience || '',
      previousClub: p.previousClub || '',
      additionalNotes: p.additionalNotes || '',
      parentId: p.parentId || '',
      guardianIds: getPlayerGuardianIds(p),
      guardianName: p.guardianName || '',
      guardianContact: p.guardianContact || '',
      guardianRelation: p.guardianRelation || 'Wali',
      status: p.status || 'active',
      coachNotes: p.coachNotes || '',
      coachNotesForParent: p.coachNotesForParent || '',
      parentRecommendations: p.parentRecommendations || '',
      individualTarget: p.individualTarget || '',
      registrationId: p.registrationId || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const payload = cleanObject(fullObj, PLAYER_KEYS, PLAYER_LIMITS);
    try {
      await setDoc(doc(db, 'players', playerId), payload);
      const snap = await getDoc(doc(db, 'players', playerId));
      return normalizeDocData<Player>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `players/${playerId}`);
    }
  },

  async updatePlayer(id: string, p: Partial<Player>): Promise<Player> {
    const cleanP: Record<string, any> = { ...p };
    if (p.birthDate) {
      cleanP.birthYear = normalizeBirthYear(p.birthDate, p.birthYear);
    }
    if (
      cleanP.playerCategory !== undefined &&
      !['PRO', 'RISING', 'JUNIOR', 'BEGINNER'].includes(String(cleanP.playerCategory))
    ) {
      delete cleanP.playerCategory;
    }
    delete cleanP.createdAt;
    delete cleanP.id;
    const payload = cleanObject(
      { ...cleanP, updatedAt: serverTimestamp() },
      PLAYER_KEYS,
      PLAYER_LIMITS
    );
    try {
      await updateDoc(doc(db, 'players', id), payload);
      const snap = await getDoc(doc(db, 'players', id));
      return normalizeDocData<Player>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `players/${id}`);
    }
  },

  async deletePlayer(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'players', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `players/${id}`);
    }
  },

  async importPlayersCsv(
    playersList: Partial<Player>[],
    existingPlayers: Player[]
  ): Promise<{ count: number; players: Player[] }> {
    const year = new Date().getFullYear();
    const existingNums = existingPlayers
      .map((pl) => {
        const parts = (pl.id || '').split('-');
        return parseInt(parts[parts.length - 1], 10) || 0;
      })
      .filter((n) => !isNaN(n));
    let nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;

    const createdPlayers: Player[] = [];
    const batchItems: Array<{ id: string; payload: Record<string, any> }> = [];
    const nowIso = new Date().toISOString();

    for (const p of playersList) {
      const playerId = p.id ? sanitizeId(p.id) : `CFA-${year}-${String(nextNum++).padStart(3, '0')}`;
      const birthYear = normalizeBirthYear(p.birthDate, p.birthYear);

      const playerObj: Player = {
        id: playerId,
        fullName: p.fullName || 'Pemain Impor',
        nickname: p.nickname || (p.fullName ? p.fullName.split(' ')[0] : 'Pemain'),
        photoUrl: p.photoUrl || '',
        birthDate: p.birthDate || `${birthYear}-01-01`,
        birthYear,
        gender: p.gender || 'Laki-laki',
        joinDate: p.joinDate || nowIso.split('T')[0],
        teamId: p.teamId || 'team-b',
        primaryPosition: p.primaryPosition || 'Gelandang Tengah (Central Midfield)',
        secondaryPosition: p.secondaryPosition || '',
        dominantFoot: p.dominantFoot || 'Kanan',
        guardianName: p.guardianName || '',
        guardianContact: p.guardianContact || '',
        guardianRelation: p.guardianRelation || 'Wali',
        status: p.status || 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const payload = cleanObject(
        {
          ...playerObj,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        PLAYER_KEYS,
        PLAYER_LIMITS
      );

      batchItems.push({ id: playerId, payload });
      createdPlayers.push(playerObj);
    }

    try {
      await commitSetOpsInChunks('players', batchItems);
      return { count: createdPlayers.length, players: createdPlayers };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'players-csv-import');
    }
  },

  async deleteTestPlayers(existingPlayers: Player[]): Promise<{ count: number; remainingPlayers: number }> {
    const testPlayers = existingPlayers.filter((p) => {
      const name = (p.fullName || '').toLowerCase();
      const id = (p.id || '').toLowerCase();
      return (
        name.includes('dummy') ||
        name.includes('test player') ||
        name.includes('uji coba') ||
        id.includes('test')
      );
    });
    if (testPlayers.length === 0) {
      return { count: 0, remainingPlayers: existingPlayers.length };
    }
    try {
      await commitDeleteDocsInChunks(
        'players',
        testPlayers.map((tp) => tp.id)
      );
      return {
        count: testPlayers.length,
        remainingPlayers: Math.max(0, existingPlayers.length - testPlayers.length),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'players-test-cleanup');
    }
  },

  // --- Sessions ---
  async saveSession(s: Partial<TrainingSession>, id?: string): Promise<TrainingSession> {
    const sessionId = id ? sanitizeId(id) : makeSafeId('SES');
    const resolvedCategory = resolveSessionCategory({
      playerCategory: isValidSessionCategory(s.playerCategory) ? s.playerCategory : undefined,
      playerCategoryId: isValidSessionCategoryId(s.playerCategoryId) ? s.playerCategoryId : undefined,
      teamId: s.teamId || 'all',
    });
    const payload = cleanObject(
      {
        id: sessionId,
        date: normalizeDateIso(s.date) || getWibNowParts().dateIso,
        time: s.time || '16:00 - 17:30',
        teamId: s.teamId || 'all',
        ...(resolvedCategory
          ? {
              playerCategory: resolvedCategory.category,
              playerCategoryId: resolvedCategory.categoryId,
            }
          : {}),
        coachName: s.coachName || 'Pelatih CFA',
        focus: s.focus || 'Koordinasi & Keterampilan Gerak',
        objective: s.objective || '',
        drillDescription: s.drillDescription || '',
        plannedDurationMinutes: Number(s.plannedDurationMinutes) || 75,
        actualDurationMinutes: Number(s.actualDurationMinutes) || Number(s.plannedDurationMinutes) || 75,
        equipment: s.equipment || 'Bola & Marker',
        location: s.location || 'Lapangan Utama Castindo',
        evaluationNotes: s.evaluationNotes || '',
        status: s.status || 'scheduled',
        ...(id ? {} : { createdAt: serverTimestamp() }),
      },
      [
        'id',
        'date',
        'time',
        'teamId',
        'playerCategory',
        'playerCategoryId',
        'coachName',
        'focus',
        'objective',
        'drillDescription',
        'plannedDurationMinutes',
        'actualDurationMinutes',
        'equipment',
        'location',
        'evaluationNotes',
        'status',
        'createdAt',
      ],
      {
        id: 128,
        date: 32,
        time: 40,
        teamId: 64,
        playerCategory: 24,
        playerCategoryId: 32,
        coachName: 120,
        focus: 120,
        objective: 400,
        drillDescription: 1000,
        equipment: 300,
        location: 160,
        evaluationNotes: 800,
      }
    );

    try {
      if (id) {
        await updateDoc(doc(db, 'trainingSessions', sessionId), payload);
      } else {
        await setDoc(doc(db, 'trainingSessions', sessionId), payload);
      }
      const snap = await getDoc(doc(db, 'trainingSessions', sessionId));
      return normalizeDocData<TrainingSession>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `trainingSessions/${sessionId}`);
    }
  },

  async deleteSession(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'trainingSessions', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `trainingSessions/${id}`);
    }
  },

  // --- Attendance & Training Load Batches ---
  async batchSaveAttendance(
    sessionId: string,
    records: Array<{
      playerId: string;
      status: AttendanceRecord['status'];
      actualMinutes: number;
      notes?: string;
    }>,
    players: Player[],
    sessionContext?: Pick<TrainingSession, 'id' | 'teamId' | 'playerCategory' | 'playerCategoryId'> | null,
    existingAttendance?: AttendanceRecord[]
  ): Promise<void> {
    try {
      // Deduplicate by playerId so duplicate attendance for the same player & session is prevented
      const dedupedByPlayer = new Map<
        string,
        {
          playerId: string;
          status: AttendanceRecord['status'];
          actualMinutes: number;
          notes?: string;
        }
      >();
      for (const r of records) {
        if (r && r.playerId) {
          dedupedByPlayer.set(r.playerId, r);
        }
      }

      const existingByPlayer = new Map<string, AttendanceRecord>();
      (existingAttendance || []).forEach((rec) => {
        if (rec && rec.sessionId === sessionId && rec.playerId) {
          existingByPlayer.set(rec.playerId, rec);
        }
      });

      const resolvedSessionCat = sessionContext ? resolveSessionCategory(sessionContext) : null;

      const batchItems = Array.from(dedupedByPlayer.values()).map((r) => {
        const docId = sanitizeId(`att-${sessionId}-${r.playerId}`);
        const player = players.find((p) => p.id === r.playerId);
        const existing = existingByPlayer.get(r.playerId);
        const parentId = player?.parentId || existing?.parentId || '';
        const guardianIds = getPlayerGuardianIds(player);
        const resolvedGuardianIds =
          guardianIds.length > 0 ? guardianIds : existing?.guardianIds || [];
        const teamId = existing?.teamId || player?.teamId || '';

        // Preserve historical category snapshot if this attendance record was saved earlier
        const explicitPlayerCat = getExplicitPlayerCategory(player);
        const snapshotPlayerCategory = existing?.playerCategory || explicitPlayerCat || undefined;
        const snapshotPlayerCategoryId =
          existing?.playerCategoryId ||
          (snapshotPlayerCategory ? getPlayerCategoryId(snapshotPlayerCategory) : undefined);
        const snapshotSessionCategory =
          existing?.sessionCategory || resolvedSessionCat?.category || undefined;
        const snapshotSessionCategoryId =
          existing?.sessionCategoryId ||
          (snapshotSessionCategory ? getSessionCategoryId(snapshotSessionCategory) : undefined);

        return {
          id: docId,
          payload: {
            id: docId,
            sessionId: truncateStr(sessionId, 128),
            playerId: truncateStr(r.playerId, 128),
            ...(teamId ? { teamId: truncateStr(teamId, 64) } : {}),
            ...(snapshotPlayerCategory ? { playerCategory: snapshotPlayerCategory } : {}),
            ...(snapshotPlayerCategoryId ? { playerCategoryId: snapshotPlayerCategoryId } : {}),
            ...(snapshotSessionCategory ? { sessionCategory: snapshotSessionCategory } : {}),
            ...(snapshotSessionCategoryId ? { sessionCategoryId: snapshotSessionCategoryId } : {}),
            ...(parentId ? { parentId: truncateStr(parentId, 128) } : {}),
            ...(resolvedGuardianIds.length > 0 ? { guardianIds: resolvedGuardianIds } : {}),
            status: r.status,
            actualMinutes: clampSessionMinutes(r.actualMinutes, 0),
            notes: truncateStr(r.notes || '', 400),
            recordedAt: serverTimestamp(),
          },
        };
      });
      await commitSetOpsInChunks('attendanceRecords', batchItems);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendanceRecords');
    }
  },

  async batchSaveTrainingLoad(
    sessionId: string,
    sessionDate: string,
    records: Array<{
      playerId: string;
      actualDurationMinutes: number;
      rpe: number | null;
      playerResponseNotes?: string;
    }>,
    players: Player[],
    coachName?: string,
    existingRecords?: TrainingLoadRecord[]
  ): Promise<void> {
    try {
      const safeCoachName = truncateStr((coachName || '').trim(), 120);
      const existingByPlayer = new Map<string, TrainingLoadRecord>();
      (existingRecords || []).forEach((rec) => {
        if (rec && rec.sessionId === sessionId && rec.playerId) {
          existingByPlayer.set(rec.playerId, rec);
        }
      });

      const batchItems = records.map((r) => {
        const docId = sanitizeId(`load-${sessionId}-${r.playerId}`);
        const player = players.find((p) => p.id === r.playerId);
        const existing = existingByPlayer.get(r.playerId);
        const parentId = player?.parentId || existing?.parentId || '';
        const guardianIds = getPlayerGuardianIds(player);
        const resolvedGuardianIds =
          guardianIds.length > 0 ? guardianIds : existing?.guardianIds || [];
        const teamId = player?.teamId || existing?.teamId || '';
        const dur = clampSessionMinutes(r.actualDurationMinutes, 0);
        const rawRpe = r.rpe !== null && r.rpe !== undefined ? Number(r.rpe) : null;
        const rpeVal =
          rawRpe !== null && Number.isFinite(rawRpe)
            ? Math.min(10, Math.max(0, Math.round(rawRpe)))
            : null;
        const tlVal = rpeVal !== null ? dur * rpeVal : null;
        const nowIso = new Date().toISOString();
        const hadSubmittedRpe =
          existing !== undefined && existing.rpe !== null && existing.rpe !== undefined;

        const preservedRole =
          hadSubmittedRpe && existing?.rpeSubmittedByRole
            ? existing.rpeSubmittedByRole
            : rpeVal !== null
            ? ('coach' as const)
            : undefined;
        const preservedName =
          hadSubmittedRpe && existing?.rpeSubmittedByName
            ? truncateStr(existing.rpeSubmittedByName, 120)
            : rpeVal !== null && safeCoachName
            ? safeCoachName
            : undefined;

        const payload: Record<string, any> = {
          id: docId,
          sessionId: truncateStr(sessionId, 128),
          playerId: truncateStr(r.playerId, 128),
          ...(teamId ? { teamId: truncateStr(teamId, 64) } : {}),
          ...(parentId ? { parentId: truncateStr(parentId, 128) } : {}),
          ...(resolvedGuardianIds.length > 0 ? { guardianIds: resolvedGuardianIds } : {}),
          sessionDate: truncateStr(sessionDate, 32),
          actualDurationMinutes: dur,
          rpe: rpeVal,
          trainingLoad: tlVal,
          playerResponseNotes: truncateStr(r.playerResponseNotes || '', 400),
          rpeStatus: rpeVal !== null ? ('submitted' as const) : ('pending' as const),
          ...(preservedRole ? { rpeSubmittedByRole: preservedRole } : {}),
          ...(preservedName ? { rpeSubmittedByName: preservedName } : {}),
          ...(rpeVal !== null
            ? {
                submittedAt: existing?.submittedAt || existing?.recordedAt || nowIso,
                originalRpe:
                  existing?.originalRpe !== undefined ? existing.originalRpe : hadSubmittedRpe ? existing!.rpe : rpeVal,
                originalDurationMinutes:
                  existing?.originalDurationMinutes !== undefined
                    ? existing.originalDurationMinutes
                    : hadSubmittedRpe
                    ? existing!.actualDurationMinutes
                    : dur,
                ...(existing?.originalSubmittedByRole || preservedRole
                  ? { originalSubmittedByRole: existing?.originalSubmittedByRole || preservedRole }
                  : {}),
                ...(existing?.originalSubmittedByName || preservedName
                  ? {
                      originalSubmittedByName: truncateStr(
                        existing?.originalSubmittedByName || preservedName || '',
                        120
                      ),
                    }
                  : {}),
                ...(existing?.originalSubmittedAt || existing?.submittedAt || existing?.recordedAt
                  ? {
                      originalSubmittedAt:
                        existing?.originalSubmittedAt || existing?.submittedAt || existing?.recordedAt,
                    }
                  : { originalSubmittedAt: nowIso }),
              }
            : {}),
          ...(existing?.revisedByCoachName
            ? { revisedByCoachName: truncateStr(existing.revisedByCoachName, 120) }
            : {}),
          ...(existing?.revisedAt ? { revisedAt: existing.revisedAt } : {}),
          ...(existing?.revisionReason
            ? { revisionReason: truncateStr(existing.revisionReason, 300) }
            : {}),
          ...(Array.isArray(existing?.revisionHistory) && existing.revisionHistory.length > 0
            ? { revisionHistory: existing.revisionHistory.slice(-20) }
            : {}),
          recordedAt: serverTimestamp(),
        };

        return { id: docId, payload };
      });
      await commitSetOpsInChunks('trainingLoadRecords', batchItems);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'trainingLoadRecords');
    }
  },

  async saveParentTrainingRpe(params: {
    sessionId: string;
    sessionDate: string;
    player: Player;
    parentName: string;
    actualDurationMinutes: number;
    rpe: number;
    playerResponseNotes?: string;
    hasExistingRecord?: boolean;
  }): Promise<TrainingLoadRecord> {
    const {
      sessionId,
      sessionDate,
      player,
      parentName,
      actualDurationMinutes,
      rpe,
      playerResponseNotes,
    } = params;

    const cleanSessionId = sanitizeId(sessionId);
    const cleanPlayerId = sanitizeId(player.id);
    const docId = sanitizeId(`load-${cleanSessionId}-${cleanPlayerId}`);
    const ref = doc(db, 'trainingLoadRecords', docId);
    const dur = clampSessionMinutes(actualDurationMinutes, 0);
    const rawRpe = Number(rpe);
    if (!Number.isFinite(rawRpe)) {
      throw new Error('Skala RPE wajib dipilih antara 0 hingga 10.');
    }
    const rpeVal = Math.min(10, Math.max(0, Math.round(rawRpe)));
    const tlVal = dur * rpeVal;
    const safeNotes = truncateStr((playerResponseNotes || '').trim(), 400);
    const safeParentName = truncateStr((parentName || 'Wali Murid').trim(), 120);

    let currentOp: OperationType = OperationType.GET;
    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        if (existingData.rpe !== null && existingData.rpe !== undefined) {
          throw new Error(
            'RPE untuk sesi latihan ini sudah dikirim sebelumnya. Jika perlu koreksi, silakan hubungi pelatih.'
          );
        }

        const existingParentId =
          typeof existingData.parentId === 'string' ? existingData.parentId : '';
        const existingGuardianIds: string[] = Array.isArray(existingData.guardianIds)
          ? existingData.guardianIds.filter(
              (g: unknown): g is string => typeof g === 'string' && g.trim().length > 0
            )
          : [];
        const currentUid = auth.currentUser?.uid || '';

        const updatePayload: Record<string, any> = {
          actualDurationMinutes: dur,
          rpe: rpeVal,
          trainingLoad: tlVal,
          playerResponseNotes: safeNotes,
          rpeStatus: 'submitted',
          rpeSubmittedByRole: 'parent',
          rpeSubmittedByName: safeParentName,
          submittedAt: serverTimestamp(),
          originalRpe: rpeVal,
          originalDurationMinutes: dur,
          originalSubmittedByRole: 'parent',
          originalSubmittedByName: safeParentName,
          originalSubmittedAt: serverTimestamp(),
          recordedAt: serverTimestamp(),
        };

        if (!existingParentId && player.parentId) {
          updatePayload.parentId = truncateStr(player.parentId, 128);
        }
        if (currentUid && !existingGuardianIds.includes(currentUid)) {
          updatePayload.guardianIds = Array.from(
            new Set([...existingGuardianIds, currentUid])
          ).slice(0, 6);
        }

        currentOp = OperationType.UPDATE;
        await updateDoc(ref, updatePayload);
      } else {
        const guardianIds = getPlayerGuardianIds(player);
        const ownerParentId = player.parentId || '';
        const payload = {
          id: docId,
          sessionId: truncateStr(cleanSessionId, 128),
          playerId: truncateStr(cleanPlayerId, 128),
          teamId: truncateStr(player.teamId || '', 64),
          ...(ownerParentId ? { parentId: truncateStr(ownerParentId, 128) } : {}),
          ...(guardianIds.length > 0 ? { guardianIds } : {}),
          sessionDate: truncateStr(sessionDate, 32),
          actualDurationMinutes: dur,
          rpe: rpeVal,
          trainingLoad: tlVal,
          playerResponseNotes: safeNotes,
          rpeStatus: 'submitted' as const,
          rpeSubmittedByRole: 'parent' as const,
          rpeSubmittedByName: safeParentName,
          submittedAt: serverTimestamp(),
          originalRpe: rpeVal,
          originalDurationMinutes: dur,
          originalSubmittedByRole: 'parent' as const,
          originalSubmittedByName: safeParentName,
          originalSubmittedAt: serverTimestamp(),
          recordedAt: serverTimestamp(),
        };
        currentOp = OperationType.CREATE;
        await setDoc(ref, payload);
      }
      currentOp = OperationType.GET;
      const snap = await getDoc(ref);
      return normalizeDocData<TrainingLoadRecord>(snap.data());
    } catch (err) {
      if (
        err instanceof Error &&
        err.message.includes('sudah dikirim sebelumnya')
      ) {
        throw err;
      }
      handleFirestoreError(err, currentOp, `trainingLoadRecords/${docId}`);
    }
  },

  async reviseTrainingLoadRecord(params: {
    existing: TrainingLoadRecord;
    newRpe: number;
    newDurationMinutes: number;
    playerResponseNotes?: string;
    coachName: string;
    reason?: string;
  }): Promise<TrainingLoadRecord> {
    const { existing, newRpe, newDurationMinutes, playerResponseNotes, coachName, reason } = params;
    const docId = sanitizeId(existing.id || `load-${existing.sessionId}-${existing.playerId}`);
    const ref = doc(db, 'trainingLoadRecords', docId);
    const dur = clampSessionMinutes(newDurationMinutes, existing.actualDurationMinutes || 0);
    const rawRpe = Number(newRpe);
    if (!Number.isFinite(rawRpe)) {
      throw new Error('Skala RPE revisi wajib antara 0 hingga 10.');
    }
    const rpeVal = Math.min(10, Math.max(0, Math.round(rawRpe)));
    const tlVal = dur * rpeVal;
    const safeCoachName = truncateStr((coachName || 'Pelatih').trim(), 120);
    const safeReason = truncateStr((reason || '').trim(), 300);
    const safeNotes = truncateStr(
      (playerResponseNotes !== undefined ? playerResponseNotes : existing.playerResponseNotes || '').trim(),
      400
    );
    const nowIso = new Date().toISOString();

    const originalRpe =
      existing.originalRpe !== undefined ? existing.originalRpe : existing.rpe;
    const originalDurationMinutes =
      existing.originalDurationMinutes !== undefined
        ? existing.originalDurationMinutes
        : existing.actualDurationMinutes;
    const originalSubmittedByRole =
      existing.originalSubmittedByRole || existing.rpeSubmittedByRole || 'coach';
    const originalSubmittedByName = truncateStr(
      existing.originalSubmittedByName || existing.rpeSubmittedByName || safeCoachName,
      120
    );
    const originalSubmittedAt =
      existing.originalSubmittedAt || existing.submittedAt || existing.recordedAt || nowIso;

    const entry: TrainingLoadRevisionEntry = {
      previousRpe: existing.rpe,
      newRpe: rpeVal,
      previousDurationMinutes: existing.actualDurationMinutes,
      newDurationMinutes: dur,
      revisedByRole: 'coach',
      revisedByName: safeCoachName,
      ...(safeReason ? { reason: safeReason } : {}),
      revisedAt: nowIso,
    };

    const nextHistory = [
      ...(Array.isArray(existing.revisionHistory) ? existing.revisionHistory : []),
      entry,
    ].slice(-20);

    try {
      await updateDoc(ref, {
        actualDurationMinutes: dur,
        rpe: rpeVal,
        trainingLoad: tlVal,
        playerResponseNotes: safeNotes,
        rpeStatus: 'submitted',
        ...(existing.rpeSubmittedByRole ? {} : { rpeSubmittedByRole: originalSubmittedByRole }),
        ...(existing.rpeSubmittedByName ? {} : { rpeSubmittedByName: originalSubmittedByName }),
        ...(existing.submittedAt ? {} : { submittedAt: originalSubmittedAt }),
        originalRpe,
        originalDurationMinutes,
        originalSubmittedByRole,
        originalSubmittedByName,
        originalSubmittedAt,
        revisedByCoachName: safeCoachName,
        revisedAt: nowIso,
        ...(safeReason ? { revisionReason: safeReason } : {}),
        revisionHistory: nextHistory,
        recordedAt: serverTimestamp(),
      });
      const snap = await getDoc(ref);
      return normalizeDocData<TrainingLoadRecord>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `trainingLoadRecords/${docId}`);
    }
  },

  // --- Evaluations ---
  async saveEvaluation(
    data: Partial<TechnicalTacticalEvaluation>,
    players: Player[],
    id?: string
  ): Promise<TechnicalTacticalEvaluation> {
    const evalId = id ? sanitizeId(id) : makeSafeId('EVAL');
    const player = players.find((p) => p.id === data.playerId);
    const parentId = player?.parentId || data.parentId || '';
    const guardianIds = getPlayerGuardianIds(player);
    const teamId = player?.teamId || data.teamId || '';

    const payload = cleanObject(
      {
        ...data,
        id: evalId,
        ...(teamId ? { teamId } : {}),
        ...(parentId ? { parentId } : {}),
        ...(guardianIds.length > 0 ? { guardianIds } : {}),
        publishedToParents: data.publishedToParents ?? false,
        ...(id ? {} : { createdAt: serverTimestamp() }),
      },
      [
        'id',
        'playerId',
        'teamId',
        'parentId',
        'guardianIds',
        'date',
        'context',
        'evaluatorName',
        'dribblingScore',
        'passingScore',
        'ballControlScore',
        'firstTouchScore',
        'finishingScore',
        'ballShieldingScore',
        'oneVsOneScore',
        'bodyOrientationScore',
        'supportAfterPassScore',
        'spaceUtilizationScore',
        'decisionMakingScore',
        'attackingPositionScore',
        'defendingPositionScore',
        'transitionScore',
        'understanding7v7Score',
        'observedEvidence',
        'strengths',
        'improvementFocus',
        'publishedToParents',
        'createdAt',
      ],
      {
        id: 128,
        playerId: 128,
        teamId: 64,
        parentId: 128,
        date: 32,
        evaluatorName: 120,
        observedEvidence: 800,
        strengths: 600,
        improvementFocus: 600,
      }
    );

    try {
      if (id) {
        await updateDoc(doc(db, 'evaluations', evalId), payload);
      } else {
        await setDoc(doc(db, 'evaluations', evalId), payload);
      }
      const snap = await getDoc(doc(db, 'evaluations', evalId));
      return normalizeDocData<TechnicalTacticalEvaluation>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `evaluations/${evalId}`);
    }
  },

  async togglePublishEvaluation(id: string, published: boolean): Promise<TechnicalTacticalEvaluation> {
    try {
      await updateDoc(doc(db, 'evaluations', id), { publishedToParents: published });
      const snap = await getDoc(doc(db, 'evaluations', id));
      return normalizeDocData<TechnicalTacticalEvaluation>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `evaluations/${id}`);
    }
  },

  async deleteEvaluation(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'evaluations', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `evaluations/${id}`);
    }
  },

  // --- Motor Test Results ---
  async saveMotorTestResult(
    data: Partial<MotorTestResult>,
    players: Player[],
    id?: string
  ): Promise<MotorTestResult> {
    const resId = id ? sanitizeId(id) : makeSafeId('MTR');
    const player = players.find((p) => p.id === data.playerId);
    const parentId = player?.parentId || data.parentId || '';
    const guardianIds = getPlayerGuardianIds(player);
    const teamId = player?.teamId || data.teamId || '';

    const payload = cleanObject(
      {
        ...data,
        id: resId,
        ...(teamId ? { teamId } : {}),
        ...(parentId ? { parentId } : {}),
        ...(guardianIds.length > 0 ? { guardianIds } : {}),
        numericValue: Number(data.numericValue) || 0,
        publishedToParents: data.publishedToParents ?? false,
        ...(id ? {} : { createdAt: serverTimestamp() }),
      },
      [
        'id',
        'playerId',
        'teamId',
        'parentId',
        'guardianIds',
        'testId',
        'date',
        'numericValue',
        'unit',
        'executionCondition',
        'notes',
        'testerName',
        'publishedToParents',
        'createdAt',
      ],
      {
        id: 128,
        playerId: 128,
        teamId: 64,
        parentId: 128,
        testId: 64,
        date: 32,
        unit: 40,
        executionCondition: 200,
        notes: 500,
        testerName: 120,
      }
    );

    try {
      if (id) {
        await updateDoc(doc(db, 'motorTestResults', resId), payload);
      } else {
        await setDoc(doc(db, 'motorTestResults', resId), payload);
      }
      const snap = await getDoc(doc(db, 'motorTestResults', resId));
      return normalizeDocData<MotorTestResult>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `motorTestResults/${resId}`);
    }
  },

  async togglePublishMotorTestResult(id: string, published: boolean): Promise<MotorTestResult> {
    try {
      await updateDoc(doc(db, 'motorTestResults', id), { publishedToParents: published });
      const snap = await getDoc(doc(db, 'motorTestResults', id));
      return normalizeDocData<MotorTestResult>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `motorTestResults/${id}`);
    }
  },

  async deleteMotorTestResult(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'motorTestResults', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `motorTestResults/${id}`);
    }
  },

  // --- LTAD Goals ---
  async saveLtadGoal(data: Partial<LtadGoal>, players: Player[], id?: string): Promise<LtadGoal> {
    const goalId = id ? sanitizeId(id) : makeSafeId('LTAD');
    const player = players.find((p) => p.id === data.playerId);
    const parentId = player?.parentId || data.parentId || '';
    const guardianIds = getPlayerGuardianIds(player);
    const teamId = player?.teamId || data.teamId || '';

    const payload = cleanObject(
      {
        ...data,
        id: goalId,
        ...(teamId ? { teamId } : {}),
        ...(parentId ? { parentId } : {}),
        ...(guardianIds.length > 0 ? { guardianIds } : {}),
        publishedToParents: data.publishedToParents ?? false,
        ...(id ? {} : { createdAt: serverTimestamp() }),
      },
      [
        'id',
        'playerId',
        'teamId',
        'parentId',
        'guardianIds',
        'setDate',
        'reviewDate',
        'domain',
        'baseline',
        'target',
        'indicator',
        'supportingDrills',
        'status',
        'evidenceNotes',
        'nextGoal',
        'publishedToParents',
        'createdAt',
      ],
      {
        id: 128,
        playerId: 128,
        teamId: 64,
        parentId: 128,
        setDate: 32,
        reviewDate: 32,
        domain: 60,
        baseline: 400,
        target: 400,
        indicator: 400,
        supportingDrills: 500,
        status: 40,
        evidenceNotes: 600,
        nextGoal: 400,
      }
    );

    try {
      if (id) {
        await updateDoc(doc(db, 'ltadGoals', goalId), payload);
      } else {
        await setDoc(doc(db, 'ltadGoals', goalId), payload);
      }
      const snap = await getDoc(doc(db, 'ltadGoals', goalId));
      return normalizeDocData<LtadGoal>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `ltadGoals/${goalId}`);
    }
  },

  async togglePublishLtadGoal(id: string, published: boolean): Promise<LtadGoal> {
    try {
      await updateDoc(doc(db, 'ltadGoals', id), { publishedToParents: published });
      const snap = await getDoc(doc(db, 'ltadGoals', id));
      return normalizeDocData<LtadGoal>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `ltadGoals/${id}`);
    }
  },

  async deleteLtadGoal(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'ltadGoals', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `ltadGoals/${id}`);
    }
  },

  // --- Promotion Reviews ---
  async savePromotionReview(
    data: Partial<PromotionReview>,
    id?: string,
    players: Player[] = []
  ): Promise<PromotionReview> {
    const revId = id ? sanitizeId(id) : makeSafeId('PROMO');
    const player = players.find((p) => p.id === data.playerId);
    const teamId = player?.teamId || data.teamId || '';
    const payload = cleanObject(
      {
        ...data,
        id: revId,
        ...(teamId ? { teamId } : {}),
        coachesInvolved: Array.isArray(data.coachesInvolved) ? data.coachesInvolved.slice(0, 10) : [],
        ...(id ? {} : { createdAt: serverTimestamp() }),
      },
      [
        'id',
        'playerId',
        'teamId',
        'reviewDate',
        'coachesInvolved',
        'techUnderPressure',
        'tacticalPrinciplesTimA',
        'decisionMaking',
        'motorDemands',
        'performanceConsistency',
        'learningAttitude',
        'adaptabilityToIntensity',
        'observedEvidence',
        'playerStrengths',
        'developmentNeeds',
        'recommendation',
        'followUpPlan',
        'nextReviewDate',
        'createdAt',
      ],
      {
        id: 128,
        playerId: 128,
        teamId: 64,
        reviewDate: 32,
        observedEvidence: 800,
        playerStrengths: 600,
        developmentNeeds: 600,
        recommendation: 120,
        followUpPlan: 600,
        nextReviewDate: 32,
      }
    );

    try {
      if (id) {
        await updateDoc(doc(db, 'promotionReviews', revId), payload);
      } else {
        await setDoc(doc(db, 'promotionReviews', revId), payload);
      }
      const snap = await getDoc(doc(db, 'promotionReviews', revId));
      return normalizeDocData<PromotionReview>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `promotionReviews/${revId}`);
    }
  },

  async deletePromotionReview(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'promotionReviews', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `promotionReviews/${id}`);
    }
  },

  // --- Matches (Event Management) ---
  async saveMatch(data: Partial<MatchRecord>, id?: string): Promise<MatchRecord> {
    const matchId = id ? sanitizeId(id) : makeSafeId('MATCH');
    const cleanStats = data.teamStats
      ? {
          shotsOnTarget: Math.max(0, Number(data.teamStats.shotsOnTarget) || 0),
          possession: Math.min(100, Math.max(0, Number(data.teamStats.possession) || 50)),
          corners: Math.max(0, Number(data.teamStats.corners) || 0),
          saves: Math.max(0, Number(data.teamStats.saves) || 0),
        }
      : { shotsOnTarget: 0, possession: 50, corners: 0, saves: 0 };

    const payload = cleanObject(
      {
        id: matchId,
        date: normalizeDateIso(data.date) || getWibNowParts().dateIso,
        time: data.time || '08:30 WIB',
        teamId: data.teamId || 'team-b',
        opponentName: data.opponentName || 'Tim Tamu',
        venue: data.venue || 'Lapangan Utama Castindo',
        format: data.format || '7v7',
        competitionName: data.competitionName || 'Laga Uji Coba Akademi',
        homeScore: Math.min(99, Math.max(0, Number(data.homeScore) || 0)),
        awayScore: Math.min(99, Math.max(0, Number(data.awayScore) || 0)),
        status: data.status === 'completed' ? 'completed' : 'scheduled',
        scorers: Array.isArray(data.scorers)
          ? data.scorers.map((s) => truncateStr(String(s).trim(), 80)).filter(Boolean).slice(0, 20)
          : [],
        teamStats: cleanStats,
        coachNotes: data.coachNotes || '',
        mvpPlayerId: data.mvpPlayerId || '',
        mvpPlayerName: data.mvpPlayerName || '',
        ...(id ? {} : { createdAt: serverTimestamp() }),
      },
      [
        'id', 'date', 'time', 'teamId', 'opponentName', 'venue', 'format',
        'competitionName', 'homeScore', 'awayScore', 'status', 'scorers',
        'teamStats', 'coachNotes', 'mvpPlayerId', 'mvpPlayerName', 'createdAt',
      ],
      {
        id: 128, date: 32, time: 40, teamId: 64, opponentName: 120, venue: 160,
        format: 20, competitionName: 120, coachNotes: 800, mvpPlayerId: 128, mvpPlayerName: 120,
      }
    );

    try {
      if (id) {
        await updateDoc(doc(db, 'matches', matchId), payload);
      } else {
        await setDoc(doc(db, 'matches', matchId), payload);
      }
      const snap = await getDoc(doc(db, 'matches', matchId));
      return normalizeDocData<MatchRecord>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `matches/${matchId}`);
    }
  },

  async deleteMatch(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'matches', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `matches/${id}`);
    }
  },

  // --- Coach Attendance (Separated from Player Attendance) ---
  async saveCoachAttendance(
    data: Partial<CoachAttendanceRecord>,
    id?: string
  ): Promise<CoachAttendanceRecord> {
    const recId = id
      ? sanitizeId(id)
      : sanitizeId(`catt-${data.coachId || auth.currentUser?.uid || 'coach'}-${normalizeDateIso(data.date) || getWibNowParts().dateIso}`);

    const payload = cleanObject(
      {
        id: recId,
        coachId: sanitizeId(data.coachId || auth.currentUser?.uid || 'coach'),
        coachName: data.coachName || 'Pelatih CFA',
        date: normalizeDateIso(data.date) || getWibNowParts().dateIso,
        teamId: data.teamId || 'all',
        sessionId: data.sessionId || '',
        location: data.location || 'Lapangan Utama Castindo',
        status: data.status || 'present',
        checkInTime: data.checkInTime || '07:00',
        ...(data.checkOutTime !== undefined ? { checkOutTime: data.checkOutTime } : {}),
        notes: data.notes || '',
        ...(id ? {} : { recordedAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      [
        'id', 'coachId', 'coachName', 'date', 'teamId', 'sessionId',
        'location', 'status', 'checkInTime', 'checkOutTime', 'notes', 'recordedAt', 'updatedAt',
      ],
      {
        id: 128, coachId: 128, coachName: 120, date: 32, teamId: 64,
        sessionId: 128, location: 160, checkInTime: 24, checkOutTime: 24, notes: 400,
      }
    );

    try {
      if (id) {
        await updateDoc(doc(db, 'coachAttendances', recId), payload);
      } else {
        const existingSnap = await getDoc(doc(db, 'coachAttendances', recId));
        if (existingSnap.exists()) {
          delete payload.recordedAt;
          await updateDoc(doc(db, 'coachAttendances', recId), payload);
        } else {
          await setDoc(doc(db, 'coachAttendances', recId), payload);
        }
      }
      const snap = await getDoc(doc(db, 'coachAttendances', recId));
      return normalizeDocData<CoachAttendanceRecord>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `coachAttendances/${recId}`);
    }
  },

  async deleteCoachAttendance(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'coachAttendances', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coachAttendances/${id}`);
    }
  },

  // --- Coach Education Progress ---
  async saveEducationProgress(
    data: Partial<CoachEducationProgress> & { userId: string; moduleId: string; category: string }
  ): Promise<CoachEducationProgress> {
    const uid = sanitizeId(data.userId || auth.currentUser?.uid || '');
    const modId = sanitizeId(data.moduleId);
    const docId = sanitizeId(`${uid}_${modId}`);
    const payload = cleanObject(
      {
        id: docId,
        userId: uid,
        moduleId: modId,
        category: data.category,
        status: data.status || 'in_progress',
        notes: data.notes || '',
        completedAt: data.status === 'completed' ? (data.completedAt || new Date().toISOString()) : '',
        updatedAt: serverTimestamp(),
      },
      ['id', 'userId', 'moduleId', 'category', 'status', 'notes', 'completedAt', 'updatedAt'],
      { id: 128, userId: 128, moduleId: 64, category: 80, notes: 1000, completedAt: 64 }
    );

    try {
      await setDoc(doc(db, 'coachEducationProgress', docId), payload);
      const snap = await getDoc(doc(db, 'coachEducationProgress', docId));
      return normalizeDocData<CoachEducationProgress>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `coachEducationProgress/${docId}`);
    }
  },

  // --- Academy Events ---
  async saveAcademyEvent(data: Partial<AcademyEvent>, id?: string): Promise<AcademyEvent> {
    const eventId = id ? sanitizeId(id) : makeSafeId('EVT');
    const payload = cleanObject(
      {
        id: eventId,
        title: data.title || 'Agenda Akademi Castindo',
        category: data.category || 'other',
        date: normalizeDateIso(data.date) || getWibNowParts().dateIso,
        time: data.time || '08:00 - 11:00 WIB',
        location: data.location || 'Lapangan Utama Castindo',
        teamId: data.teamId || 'all',
        opponentName: data.opponentName || '',
        status: data.status || 'scheduled',
        resultSummary: data.resultSummary || '',
        evaluationNotes: data.evaluationNotes || '',
        reminderEnabled: data.reminderEnabled ?? true,
        createdBy: data.createdBy || auth.currentUser?.displayName || 'Staf Pelatih CFA',
        ...(id ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      [
        'id', 'title', 'category', 'date', 'time', 'location', 'teamId', 'opponentName',
        'status', 'resultSummary', 'evaluationNotes', 'reminderEnabled', 'createdBy', 'createdAt', 'updatedAt',
      ],
      {
        id: 128, title: 160, date: 32, time: 40, location: 160, teamId: 64,
        opponentName: 120, resultSummary: 300, evaluationNotes: 800, createdBy: 120,
      }
    );

    try {
      if (id) {
        await updateDoc(doc(db, 'academyEvents', eventId), payload);
      } else {
        await setDoc(doc(db, 'academyEvents', eventId), payload);
      }
      const snap = await getDoc(doc(db, 'academyEvents', eventId));
      return normalizeDocData<AcademyEvent>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `academyEvents/${eventId}`);
    }
  },

  async deleteAcademyEvent(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'academyEvents', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `academyEvents/${id}`);
    }
  },

  // --- Coach Database Profiles ---
  async saveCoachProfile(data: Partial<CoachProfile>, id?: string): Promise<CoachProfile> {
    const profileId = id ? sanitizeId(id) : sanitizeId(data.id || data.userId || makeSafeId('COACH'));
    const ref = doc(db, 'coachProfiles', profileId);
    let exists = false;
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
    } catch {
      exists = Boolean(id);
    }

    const payload = cleanObject(
      {
        id: profileId,
        ...(data.userId ? { userId: sanitizeId(data.userId) } : {}),
        name: data.name || 'Pelatih CFA',
        role: data.role || 'assistant_coach',
        assignedTeamId: data.assignedTeamId || 'all',
        ageGroupsCoached: Array.isArray(data.ageGroupsCoached)
          ? data.ageGroupsCoached.map((g) => truncateStr(String(g).trim(), 60)).filter(Boolean).slice(0, 10)
          : [],
        licenseLevel: data.licenseLevel || 'Lisensi D PSSI / Nasional',
        experienceYears: Math.min(70, Math.max(0, Number(data.experienceYears) || 0)),
        specialization: data.specialization || '',
        bio: data.bio || '',
        avatarUrl: data.avatarUrl || '',
        certificates: Array.isArray(data.certificates) ? data.certificates.slice(0, 25) : [],
        trainingHistory: Array.isArray(data.trainingHistory) ? data.trainingHistory.slice(0, 40) : [],
        ...(exists ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      [
        'id', 'userId', 'name', 'role', 'assignedTeamId', 'ageGroupsCoached',
        'licenseLevel', 'experienceYears', 'specialization', 'bio', 'avatarUrl',
        'certificates', 'trainingHistory', 'createdAt', 'updatedAt',
      ],
      {
        id: 128, userId: 128, name: 120, assignedTeamId: 64,
        licenseLevel: 120, specialization: 160, bio: 1000, avatarUrl: 300000,
      }
    );

    try {
      if (exists) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, payload);
      }
      const snap = await getDoc(ref);
      return normalizeDocData<CoachProfile>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `coachProfiles/${profileId}`);
    }
  },

  async deleteCoachProfile(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'coachProfiles', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coachProfiles/${id}`);
    }
  },

  // --- Coach Tactical Boards ---
  async saveCoachBoard(data: Partial<CoachBoard>, id?: string): Promise<CoachBoard> {
    const boardId = id ? sanitizeId(id) : makeSafeId('BOARD');
    const ref = doc(db, 'coachBoards', boardId);
    let existingSnapData: Record<string, any> | null = null;
    if (id) {
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          existingSnapData = snap.data() as Record<string, any>;
        }
      } catch {
        existingSnapData = null;
      }
    }

    const validSports = new Set(['Football', 'Futsal', 'Mini Soccer']);
    const validCategories = new Set([
      'Taktik Pertandingan',
      'Drill Latihan',
      'Set Piece',
      'Transisi',
      'Formasi Tim',
    ]);
    const validPitchTypes = new Set([
      'full',
      'half_vertical',
      'half_left',
      'half_right',
      'perspective_half',
      'perspective_full',
      'penalty_box',
      'blank_turf',
    ]);
    const validBgPresets = new Set([
      'turf_dark',
      'grass_bright',
      'court_blue',
      'wood_tan',
      'white',
      'black',
      'custom_color',
      'custom_image',
    ]);

    const rawAppearance = data.fieldAppearance;
    const sanitizedAppearance =
      rawAppearance && typeof rawAppearance === 'object'
        ? cleanObject(
            {
              linesVisible:
                typeof rawAppearance.linesVisible === 'boolean'
                  ? rawAppearance.linesVisible
                  : true,
              fieldPattern: rawAppearance.fieldPattern === 'flat' ? 'flat' : 'mown',
              backgroundPreset: validBgPresets.has(String(rawAppearance.backgroundPreset))
                ? rawAppearance.backgroundPreset
                : 'turf_dark',
              backgroundColor:
                typeof rawAppearance.backgroundColor === 'string'
                  ? rawAppearance.backgroundColor.slice(0, 24)
                  : undefined,
              customImageUrl:
                typeof rawAppearance.customImageUrl === 'string' &&
                rawAppearance.customImageUrl.length <= 245000 &&
                (rawAppearance.customImageUrl === '' ||
                  rawAppearance.customImageUrl.startsWith('https://') ||
                  /^data:image\/(jpeg|jpg|png|webp|gif);base64,/.test(
                    rawAppearance.customImageUrl
                  ))
                  ? rawAppearance.customImageUrl
                  : undefined,
            },
            ['linesVisible', 'fieldPattern', 'backgroundPreset', 'backgroundColor', 'customImageUrl'],
            { backgroundColor: 24, customImageUrl: 245000 }
          )
        : undefined;

    const frames =
      Array.isArray(data.frames) && data.frames.length > 0
        ? data.frames.slice(0, 25)
        : [{ id: 'frm-1', durationSec: 1.0, ease: 'ease-in-out', elements: [] }];

    const payload = cleanObject(
      {
        id: boardId,
        title: (data.title || 'Papan Taktik Tanpa Judul').trim() || 'Papan Taktik Tanpa Judul',
        sport: validSports.has(String(data.sport)) ? data.sport : 'Football',
        category: validCategories.has(String(data.category))
          ? data.category
          : 'Taktik Pertandingan',
        teamId: data.teamId || 'all',
        sessionId:
          data.sessionId !== undefined
            ? data.sessionId.trim()
              ? sanitizeId(data.sessionId.trim())
              : ''
            : existingSnapData?.sessionId || '',
        pitchType: validPitchTypes.has(String(data.pitchType))
          ? data.pitchType
          : 'full',
        fieldAppearance: sanitizedAppearance,
        coachId: sanitizeId(
          existingSnapData?.coachId ||
            data.coachId ||
            auth.currentUser?.uid ||
            'coach'
        ),
        coachName:
          data.coachName ||
          existingSnapData?.coachName ||
          auth.currentUser?.displayName ||
          'Pelatih CFA',
        notes: data.notes || '',
        frames,
        ...(existingSnapData ? { createdAt: existingSnapData.createdAt } : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      [
        'id',
        'title',
        'sport',
        'category',
        'teamId',
        'sessionId',
        'pitchType',
        'fieldAppearance',
        'coachId',
        'coachName',
        'notes',
        'frames',
        'createdAt',
        'updatedAt',
      ],
      {
        id: 128,
        title: 160,
        teamId: 64,
        sessionId: 128,
        coachId: 128,
        coachName: 120,
        notes: 1000,
      }
    );

    try {
      if (existingSnapData) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, payload);
      }
      const snap = await getDoc(ref);
      return normalizeDocData<CoachBoard>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `coachBoards/${boardId}`);
    }
  },

  async deleteCoachBoard(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'coachBoards', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coachBoards/${id}`);
    }
  },

  // --- Coach Logbooks (Strictly Admin + Owning Coach; Parents Denied) ---
  async saveCoachLogbook(
    data: Partial<CoachLogbook>,
    id?: string,
    options?: { isAdmin?: boolean }
  ): Promise<CoachLogbook> {
    const logbookId = id ? sanitizeId(id) : sanitizeId(data.id || makeSafeId('logbook'));
    const ref = doc(db, 'coachLogbooks', logbookId);

    let existingSnapData: any = null;
    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        existingSnapData = existingSnap.data();
      }
    } catch {
      existingSnapData = null;
    }

    const validActivityTypes = new Set<CoachLogbookActivityType>([
      'Sesi Latihan',
      'Pertandingan',
      'Recovery',
      'Tactical Review',
      'Evaluasi Individu',
    ]);
    const validStatuses = new Set<CoachLogbookStatus>([
      'Belum diisi',
      'Draft',
      'Menunggu evaluasi',
      'Lengkap',
      'Perlu revisi',
    ]);

    const requestedStatus: CoachLogbookStatus = validStatuses.has(data.status as CoachLogbookStatus)
      ? (data.status as CoachLogbookStatus)
      : existingSnapData?.status || 'Draft';

    // Non-admin coaches can never self-approve ('Lengkap') or forge 'Perlu revisi'
    const safeStatus: CoachLogbookStatus = options?.isAdmin
      ? requestedStatus
      : requestedStatus === 'Lengkap' || requestedStatus === 'Perlu revisi'
      ? 'Menunggu evaluasi'
      : requestedStatus;

    const cleanBoardIds = Array.from(
      new Set(
        (Array.isArray(data.coachBoardIds)
          ? data.coachBoardIds
          : existingSnapData?.coachBoardIds || []
        )
          .map((bid: string) => (bid || '').trim())
          .filter(Boolean)
          .map((bid: string) => sanitizeId(bid))
      )
    ).slice(0, 20);

    const safeSessionId =
      data.sessionId !== undefined
        ? data.sessionId.trim()
          ? sanitizeId(data.sessionId.trim())
          : ''
        : existingSnapData?.sessionId || '';

    const safeDate =
      typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date.trim())
        ? data.date.trim()
        : existingSnapData?.date || new Date().toISOString().slice(0, 10);

    const clampNum = (val: unknown, min: number, max: number, fallback = 0): number => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.round(n)));
    };

    const realizationSummary = String(
      data.realizationSummary ?? existingSnapData?.realizationSummary ?? ''
    ).slice(0, 2000);
    const realizationConfirmed = Boolean(
      data.realizationConfirmed ?? existingSnapData?.realizationConfirmed ?? false
    );

    const payload = cleanObject(
      {
        id: logbookId,
        sessionId: safeSessionId,
        coachBoardIds: cleanBoardIds,
        teamId: String(data.teamId || existingSnapData?.teamId || 'all').slice(0, 64),
        coachId: sanitizeId(
          existingSnapData?.coachId || data.coachId || auth.currentUser?.uid || 'coach'
        ),
        coachName: String(
          data.coachName ||
            existingSnapData?.coachName ||
            auth.currentUser?.displayName ||
            'Pelatih CFA'
        ).slice(0, 120),
        date: safeDate,
        activityType: validActivityTypes.has(data.activityType as CoachLogbookActivityType)
          ? (data.activityType as CoachLogbookActivityType)
          : existingSnapData?.activityType || 'Sesi Latihan',
        trainingTopic: String(
          data.trainingTopic ?? existingSnapData?.trainingTopic ?? 'Sesi Latihan CFA'
        )
          .trim()
          .slice(0, 160) || 'Sesi Latihan CFA',
        trainingObjective: String(
          data.trainingObjective ?? existingSnapData?.trainingObjective ?? ''
        ).slice(0, 1000),
        plannedDurationMinutes: clampNum(
          data.plannedDurationMinutes ?? existingSnapData?.plannedDurationMinutes,
          0,
          600,
          0
        ),
        actualDurationMinutes: clampNum(
          data.actualDurationMinutes ?? existingSnapData?.actualDurationMinutes,
          0,
          600,
          0
        ),
        plannedSummary: String(data.plannedSummary ?? existingSnapData?.plannedSummary ?? '').slice(
          0,
          2000
        ),
        realizationSummary,
        realizationConfirmed,
        attendancePresentCount: clampNum(
          data.attendancePresentCount ?? existingSnapData?.attendancePresentCount,
          0,
          500,
          0
        ),
        attendanceTotalCount: clampNum(
          data.attendanceTotalCount ?? existingSnapData?.attendanceTotalCount,
          0,
          500,
          0
        ),
        evaluationNotes: String(data.evaluationNotes ?? existingSnapData?.evaluationNotes ?? '').slice(
          0,
          2000
        ),
        playerHighlights: String(
          data.playerHighlights ?? existingSnapData?.playerHighlights ?? ''
        ).slice(0, 1500),
        challengesAndObstacles: String(
          data.challengesAndObstacles ?? existingSnapData?.challengesAndObstacles ?? ''
        ).slice(0, 1500),
        recommendations: String(data.recommendations ?? existingSnapData?.recommendations ?? '').slice(
          0,
          1500
        ),
        status: safeStatus,
        // Preserve admin review metadata for non-admins so rules match strictly
        adminFeedback: options?.isAdmin
          ? String(data.adminFeedback ?? existingSnapData?.adminFeedback ?? '').slice(0, 1500)
          : String(existingSnapData?.adminFeedback ?? ''),
        reviewedByUid: options?.isAdmin
          ? String(data.reviewedByUid ?? existingSnapData?.reviewedByUid ?? '').slice(0, 128)
          : String(existingSnapData?.reviewedByUid ?? ''),
        reviewedByName: options?.isAdmin
          ? String(data.reviewedByName ?? existingSnapData?.reviewedByName ?? '').slice(0, 120)
          : String(existingSnapData?.reviewedByName ?? ''),
        reviewedAt: options?.isAdmin
          ? data.reviewedAt ?? existingSnapData?.reviewedAt ?? ''
          : existingSnapData?.reviewedAt ?? '',
        submittedAt:
          safeStatus === 'Menunggu evaluasi'
            ? existingSnapData?.submittedAt || new Date().toISOString()
            : data.submittedAt ?? existingSnapData?.submittedAt ?? '',
        ...(existingSnapData
          ? { createdAt: existingSnapData.createdAt }
          : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      [
        'id',
        'sessionId',
        'coachBoardIds',
        'teamId',
        'coachId',
        'coachName',
        'date',
        'activityType',
        'trainingTopic',
        'trainingObjective',
        'plannedDurationMinutes',
        'actualDurationMinutes',
        'plannedSummary',
        'realizationSummary',
        'realizationConfirmed',
        'attendancePresentCount',
        'attendanceTotalCount',
        'evaluationNotes',
        'playerHighlights',
        'challengesAndObstacles',
        'recommendations',
        'status',
        'adminFeedback',
        'reviewedByUid',
        'reviewedByName',
        'reviewedAt',
        'submittedAt',
        'createdAt',
        'updatedAt',
      ],
      {
        id: 128,
        sessionId: 128,
        teamId: 64,
        coachId: 128,
        coachName: 120,
        trainingTopic: 160,
        trainingObjective: 1000,
        plannedSummary: 2000,
        realizationSummary: 2000,
        evaluationNotes: 2000,
        playerHighlights: 1500,
        challengesAndObstacles: 1500,
        recommendations: 1500,
        adminFeedback: 1500,
        reviewedByUid: 128,
        reviewedByName: 120,
      }
    );

    try {
      if (existingSnapData) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, payload);
      }
      const snap = await getDoc(ref);
      return normalizeDocData<CoachLogbook>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `coachLogbooks/${logbookId}`);
    }
  },

  async reviewCoachLogbook(params: {
    id: string;
    status: 'Lengkap' | 'Perlu revisi';
    adminFeedback: string;
    reviewerUid: string;
    reviewerName: string;
  }): Promise<CoachLogbook> {
    const logbookId = sanitizeId(params.id);
    const ref = doc(db, 'coachLogbooks', logbookId);
    try {
      await updateDoc(ref, {
        status: params.status,
        adminFeedback: String(params.adminFeedback || '').trim().slice(0, 1500),
        reviewedByUid: sanitizeId(params.reviewerUid),
        reviewedByName: String(params.reviewerName || 'Administrator CFA').slice(0, 120),
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const snap = await getDoc(ref);
      return normalizeDocData<CoachLogbook>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `coachLogbooks/${logbookId}`);
    }
  },

  async deleteCoachLogbook(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'coachLogbooks', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coachLogbooks/${id}`);
    }
  },

  // --- Teams & Motor Test Protocols ---
  async saveTeam(t: Partial<Team>, id?: string): Promise<Team> {
    const teamId = id ? sanitizeId(id) : sanitizeId(t.id || makeSafeId('team'));
    const payload = cleanObject(
      {
        id: teamId,
        code: t.code || teamId.toUpperCase(),
        name: t.name || 'Tim Baru',
        ageGroup: t.ageGroup || 'Usia Dini',
        format: t.format || '7v7',
        weeklySessionsCount: Number(t.weeklySessionsCount) || 3,
        description: t.description || '',
        active: t.active ?? true,
      },
      ['id', 'code', 'name', 'ageGroup', 'format', 'weeklySessionsCount', 'description', 'active'],
      { id: 64, code: 40, name: 120, ageGroup: 80, format: 20, description: 600 }
    );
    try {
      await setDoc(doc(db, 'teams', teamId), payload);
      const snap = await getDoc(doc(db, 'teams', teamId));
      return normalizeDocData<Team>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `teams/${teamId}`);
    }
  },

  async deleteTeam(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'teams', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teams/${id}`);
    }
  },

  async saveMotorTest(t: Partial<MotorTest>, id?: string): Promise<MotorTest> {
    const testId = id ? sanitizeId(id) : sanitizeId(t.id || makeSafeId('test'));
    const payload = cleanObject(
      {
        id: testId,
        name: t.name || 'Tes Motorik',
        category: t.category || 'Tes Kustom',
        objective: t.objective || '',
        protocol: t.protocol || '',
        unit: t.unit || 'detik',
        equipment: t.equipment || '',
        higherIsBetter: Boolean(t.higherIsBetter),
      },
      ['id', 'name', 'category', 'objective', 'protocol', 'unit', 'equipment', 'higherIsBetter'],
      { id: 64, name: 120, category: 60, objective: 400, protocol: 800, unit: 40, equipment: 200 }
    );
    try {
      await setDoc(doc(db, 'motorTests', testId), payload);
      const snap = await getDoc(doc(db, 'motorTests', testId));
      return normalizeDocData<MotorTest>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `motorTests/${testId}`);
    }
  },

  async deleteMotorTest(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'motorTests', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `motorTests/${id}`);
    }
  },

  // --- Self-Service Registrations ---
  async createRegistration(data: Partial<PlayerRegistration>): Promise<PlayerRegistration> {
    const regId = data.id ? sanitizeId(data.id) : makeSafeId('reg');
    const year = new Date().getFullYear();
    const suffix = Date.now().toString().slice(-4);
    const regNumber = data.registrationNumber || `REG-${year}-${suffix}`;
    const birthYear = data.birthDate ? new Date(data.birthDate).getFullYear() || year - 8 : year - 8;

    const parsedJersey =
      data.jerseyNumber !== undefined &&
      Number.isFinite(Number(data.jerseyNumber)) &&
      Number.isInteger(Number(data.jerseyNumber)) &&
      Number(data.jerseyNumber) >= 1 &&
      Number(data.jerseyNumber) <= 99
        ? Number(data.jerseyNumber)
        : undefined;

    const payload = cleanObject(
      {
        ...data,
        id: regId,
        registrationNumber: regNumber,
        birthYear,
        jerseyNumber: parsedJersey,
        parentId: data.parentId || auth.currentUser?.uid || '',
        status: data.status || 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      REGISTRATION_KEYS,
      REGISTRATION_LIMITS
    );

    try {
      await setDoc(doc(db, 'playerRegistrations', regId), payload);
      const snap = await getDoc(doc(db, 'playerRegistrations', regId));
      return normalizeDocData<PlayerRegistration>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `playerRegistrations/${regId}`);
    }
  },

  async updateRegistration(id: string, updates: Partial<PlayerRegistration>): Promise<PlayerRegistration> {
    const parsedJerseyUpdate =
      updates.jerseyNumber !== undefined
        ? Number.isFinite(Number(updates.jerseyNumber)) &&
          Number.isInteger(Number(updates.jerseyNumber)) &&
          Number(updates.jerseyNumber) >= 1 &&
          Number(updates.jerseyNumber) <= 99
          ? Number(updates.jerseyNumber)
          : undefined
        : undefined;

    const cleanUpdates = cleanObject(
      {
        ...updates,
        jerseyNumber: updates.jerseyNumber !== undefined ? parsedJerseyUpdate : undefined,
        updatedAt: serverTimestamp(),
      },
      REGISTRATION_KEYS,
      REGISTRATION_LIMITS
    );
    delete cleanUpdates.id;
    delete cleanUpdates.createdAt;
    try {
      await updateDoc(doc(db, 'playerRegistrations', id), cleanUpdates);
      const snap = await getDoc(doc(db, 'playerRegistrations', id));
      return normalizeDocData<PlayerRegistration>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `playerRegistrations/${id}`);
    }
  },

  async approveRegistration(
    id: string,
    options: { teamId: string; adminNotes?: string; reviewerName: string },
    existingPlayers: Player[]
  ): Promise<{ registration: PlayerRegistration; player: Player }> {
    const regSnap = await getDoc(doc(db, 'playerRegistrations', id));
    if (!regSnap.exists()) throw new Error('Berkas pendaftaran tidak ditemukan.');
    const reg = normalizeDocData<PlayerRegistration>(regSnap.data());

    // Idempotency guard: avoid creating duplicate Player records on double-click/retry
    if (reg.status === 'approved' && reg.approvedPlayerId) {
      const existingSnap = await getDoc(doc(db, 'players', reg.approvedPlayerId));
      if (existingSnap.exists()) {
        return {
          registration: reg,
          player: normalizeDocData<Player>(existingSnap.data()),
        };
      }
    }

    const assignedTeamId = (options.teamId || reg.assignedTeamId || 'team-b').trim() || 'team-b';

    const player = await firestoreDb.createPlayer(
      {
        fullName: reg.fullName,
        nickname: reg.nickname,
        photoUrl: reg.photoUrl,
        birthDate: reg.birthDate,
        birthPlace: reg.birthPlace,
        birthYear: reg.birthYear,
        gender: reg.gender,
        address: reg.address,
        school: reg.school,
        schoolGrade: reg.schoolGrade,
        teamId: assignedTeamId,
        ...(typeof reg.jerseyNumber === 'number' &&
        Number.isInteger(reg.jerseyNumber) &&
        reg.jerseyNumber >= 1 &&
        reg.jerseyNumber <= 99
          ? { jerseyNumber: reg.jerseyNumber }
          : {}),
        primaryPosition: reg.primaryPosition,
        secondaryPosition: reg.secondaryPosition,
        dominantFoot: reg.dominantFoot,
        playingExperience: reg.playingExperience,
        previousClub: reg.previousClub,
        additionalNotes: reg.additionalNotes,
        guardianName: reg.guardianName || '',
        guardianContact: reg.guardianContact || '',
        guardianRelation: reg.guardianRelation || 'Wali',
        registrationId: id,
        status: 'active',
        ...(reg.parentId ? { parentId: reg.parentId, guardianIds: [reg.parentId] } : {}),
      } as Partial<Player>,
      existingPlayers
    );

    const updatedReg = await firestoreDb.updateRegistration(id, {
      status: 'approved',
      assignedTeamId,
      approvedPlayerId: player.id,
      adminNotes: options.adminNotes || '',
      reviewerName: options.reviewerName,
      reviewedAt: new Date().toISOString(),
    });

    if (reg.parentId) {
      const parentSnap = await getDoc(doc(db, 'users', reg.parentId));
      if (parentSnap.exists()) {
        const parentData = normalizeDocData<User>(parentSnap.data());
        const linked = Array.from(new Set([...(parentData.linkedPlayerIds || []), player.id])).slice(0, 10);
        await updateDoc(doc(db, 'users', reg.parentId), {
          linkedPlayerIds: linked,
          updatedAt: serverTimestamp(),
        });
      }
    }

    return { registration: updatedReg, player };
  },

  async deleteRegistration(id: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'playerRegistrations', id));
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `playerRegistrations/${id}`);
    }
  },

  // --- Parent Portal Invite Codes, Link Requests & Identity Requests ---
  async createParentInviteCode(
    player: Player,
    createdBy = 'Admin',
    relationship = 'Wali'
  ): Promise<ParentInviteCode> {
    const code = sanitizeId(`INV-${player.id}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`);
    const payload = {
      id: code,
      code,
      playerId: player.id,
      playerName: truncateStr(player.fullName, 120),
      relationship: truncateStr(relationship, 40),
      isUsed: false,
      createdBy: truncateStr(createdBy, 120),
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'parentInviteCodes', code), payload);
      const snap = await getDoc(doc(db, 'parentInviteCodes', code));
      return normalizeDocData<ParentInviteCode>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `parentInviteCodes/${code}`);
    }
  },

  async createParentLinkRequest(data: Partial<ParentLinkRequest>): Promise<ParentLinkRequest> {
    const uid = auth.currentUser?.uid || data.parentId || '';
    const reqId = makeSafeId('plr');
    let cleanCode = '';
    let resolvedPlayerId = truncateStr(data.playerId || '', 128);
    let resolvedPlayerName = truncateStr(data.playerName || '', 120);
    let inviteValidated = false;

    if (data.inviteCodeUsed && data.inviteCodeUsed.trim()) {
      cleanCode = sanitizeId(data.inviteCodeUsed.trim().toUpperCase());
      const invSnap = await getDoc(doc(db, 'parentInviteCodes', cleanCode));
      if (!invSnap.exists()) {
        throw new Error(
          `Kode undangan "${cleanCode}" tidak ditemukan. Periksa kembali huruf dan angka dari Administrator.`
        );
      }
      const inv = invSnap.data();
      if (inv.isUsed !== false) {
        throw new Error(
          `Kode undangan "${cleanCode}" sudah pernah digunakan. Silakan minta kode undangan baru dari Administrator.`
        );
      }
      resolvedPlayerId = inv.playerId || resolvedPlayerId;
      resolvedPlayerName = inv.playerName || resolvedPlayerName;
      inviteValidated = true;
    }

    const reqDoc = {
      id: reqId,
      parentId: uid,
      parentName: truncateStr(data.parentName || '', 120),
      parentEmail: truncateStr(data.parentEmail || '', 160),
      parentPhone: truncateStr(data.parentPhone || '', 40),
      relationship: truncateStr(data.relationship || 'Wali', 40),
      playerId: resolvedPlayerId,
      playerName: resolvedPlayerName,
      ...(cleanCode ? { inviteCodeUsed: truncateStr(cleanCode, 64) } : {}),
      status: 'pending',
      notes: truncateStr(
        inviteValidated
          ? `Kode undangan resmi (${cleanCode}) tervalidasi — menunggu konfirmasi akhir Administrator`
          : data.notes || '',
        500
      ),
      createdAt: serverTimestamp(),
    };
    try {
      const batch = writeBatch(db);
      if (inviteValidated && cleanCode) {
        batch.update(doc(db, 'parentInviteCodes', cleanCode), {
          isUsed: true,
          usedByParentId: uid,
          usedByParentName: truncateStr(data.parentName || '', 120),
          usedAt: new Date().toISOString(),
        });
      }
      batch.set(doc(db, 'parentLinkRequests', reqId), reqDoc);
      await batch.commit();

      const saved = await getDoc(doc(db, 'parentLinkRequests', reqId));
      return normalizeDocData<ParentLinkRequest>(saved.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `parentLinkRequests/${reqId}`);
    }
  },

  async approveParentLinkRequest(id: string, adminName = 'Admin'): Promise<ParentLinkRequest> {
    const reqRef = doc(db, 'parentLinkRequests', id);
    const snap = await getDoc(reqRef);
    if (!snap.exists()) throw new Error('Permintaan tautan tidak ditemukan.');
    const req = normalizeDocData<ParentLinkRequest>(snap.data());
    if (req.status === 'approved') {
      return req;
    }

    try {
      await firestoreDb.linkParentDirect(req.parentId, req.playerId, adminName);
      await updateDoc(reqRef, {
        status: 'approved',
        reviewedAt: new Date().toISOString(),
        reviewedBy: truncateStr(adminName, 120),
      });
      const updated = await getDoc(reqRef);
      return normalizeDocData<ParentLinkRequest>(updated.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `parentLinkRequests/${id}`);
    }
  },

  async rejectParentLinkRequest(id: string, reason: string, adminName = 'Admin'): Promise<ParentLinkRequest> {
    try {
      const reqRef = doc(db, 'parentLinkRequests', id);
      await updateDoc(reqRef, {
        status: 'rejected',
        rejectionReason: truncateStr(reason, 500),
        reviewedAt: new Date().toISOString(),
        reviewedBy: truncateStr(adminName, 120),
      });
      const updated = await getDoc(reqRef);
      return normalizeDocData<ParentLinkRequest>(updated.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `parentLinkRequests/${id}`);
    }
  },

  async syncChildGuardianMetadata(
    playerId: string,
    primaryParentId: string,
    guardianIds: string[]
  ): Promise<void> {
    const childCols = [
      'attendanceRecords',
      'trainingLoadRecords',
      'evaluations',
      'motorTestResults',
      'ltadGoals',
    ];
    for (const colName of childCols) {
      try {
        const snap = await getDocs(query(collection(db, colName), where('playerId', '==', playerId)));
        if (!snap.empty) {
          for (let i = 0; i < snap.docs.length; i += 400) {
            const batch = writeBatch(db);
            snap.docs.slice(i, i + 400).forEach((d) => {
              batch.update(d.ref, {
                parentId: primaryParentId,
                guardianIds: guardianIds.slice(0, 6),
              });
            });
            await batch.commit();
          }
        }
      } catch (err) {
        console.warn(`[Firestore Sync] Gagal menyinkronkan wali pada ${colName}:`, err);
      }
    }
  },

  async linkParentDirect(parentId: string, playerId: string, adminName = 'Admin'): Promise<boolean> {
    try {
      const batch = writeBatch(db);
      const userSnap = await getDoc(doc(db, 'users', parentId));
      const playerSnap = await getDoc(doc(db, 'players', playerId));

      if (userSnap.exists()) {
        const currLinks = userSnap.data().linkedPlayerIds || [];
        batch.update(doc(db, 'users', parentId), {
          linkedPlayerIds: Array.from(new Set([...currLinks, playerId])).slice(0, 10),
          status: 'approved',
          updatedAt: serverTimestamp(),
        });
      }

      let nextPrimary = parentId;
      let nextGuardians = [parentId];

      if (playerSnap.exists()) {
        const pData = playerSnap.data();
        const existingPrimary = typeof pData.parentId === 'string' ? pData.parentId.trim() : '';
        nextPrimary = existingPrimary || parentId;
        nextGuardians = Array.from(
          new Set([
            ...(existingPrimary ? [existingPrimary] : []),
            ...(Array.isArray(pData.guardianIds) ? pData.guardianIds : []),
            parentId,
          ])
        )
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .slice(0, 6);

        batch.update(doc(db, 'players', playerId), {
          parentId: nextPrimary,
          guardianIds: nextGuardians,
          updatedAt: serverTimestamp(),
        });
      }

      const logId = makeSafeId('audit');
      batch.set(doc(db, 'parentAuditLogs', logId), {
        id: logId,
        parentId,
        parentName: truncateStr(userSnap.data()?.name || 'Wali', 120),
        playerId,
        playerName: truncateStr(playerSnap.data()?.fullName || playerId, 120),
        action: 'DIRECT_LINK',
        fieldChanged: 'Penautan Akun Orang Tua',
        oldValue: '-',
        newValue: `Ditautkan oleh ${adminName}`,
        timestamp: serverTimestamp(),
      });

      await batch.commit();
      await firestoreDb.syncChildGuardianMetadata(playerId, nextPrimary, nextGuardians);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${parentId}`);
    }
  },

  async unlinkParentDirect(parentId: string, playerId: string): Promise<boolean> {
    try {
      const batch = writeBatch(db);
      const userSnap = await getDoc(doc(db, 'users', parentId));
      if (userSnap.exists()) {
        const nextLinks = (userSnap.data().linkedPlayerIds || []).filter((id: string) => id !== playerId);
        batch.update(doc(db, 'users', parentId), {
          linkedPlayerIds: nextLinks,
          updatedAt: serverTimestamp(),
        });
      }
      const playerSnap = await getDoc(doc(db, 'players', playerId));
      let nextPrimary = '';
      let remainingGuardians: string[] = [];

      if (playerSnap.exists()) {
        const pData = playerSnap.data();
        const existingPrimary = typeof pData.parentId === 'string' ? pData.parentId.trim() : '';
        remainingGuardians = Array.from(
          new Set([
            ...(existingPrimary ? [existingPrimary] : []),
            ...(Array.isArray(pData.guardianIds) ? pData.guardianIds : []),
          ])
        ).filter((id): id is string => typeof id === 'string' && id.trim().length > 0 && id !== parentId);

        nextPrimary =
          existingPrimary === parentId
            ? remainingGuardians[0] || ''
            : existingPrimary || remainingGuardians[0] || '';

        batch.update(doc(db, 'players', playerId), {
          parentId: nextPrimary,
          guardianIds: remainingGuardians,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      if (playerSnap.exists()) {
        await firestoreDb.syncChildGuardianMetadata(playerId, nextPrimary, remainingGuardians);
      }
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${parentId}`);
    }
  },

  async parentUpdateChildBasicInfo(
    parentId: string,
    playerId: string,
    updates: Partial<Player>
  ): Promise<Player> {
    const allowedParentFields = [
      'nickname',
      'photoUrl',
      'address',
      'school',
      'schoolGrade',
      'guardianContact',
    ];
    const filtered: Record<string, any> = {};
    for (const k of allowedParentFields) {
      if ((updates as any)[k] !== undefined) {
        filtered[k] = PLAYER_LIMITS[k]
          ? truncateStr((updates as any)[k], PLAYER_LIMITS[k])
          : (updates as any)[k];
      }
    }
    filtered.updatedAt = serverTimestamp();

    try {
      await updateDoc(doc(db, 'players', playerId), filtered);
      const logId = makeSafeId('audit');
      await setDoc(doc(db, 'parentAuditLogs', logId), {
        id: logId,
        parentId,
        parentName: truncateStr(auth.currentUser?.displayName || 'Orang Tua', 120),
        playerId,
        playerName: truncateStr(updates.fullName || playerId, 120),
        action: 'UPDATE_BASIC_INFO',
        fieldChanged: Object.keys(filtered).filter((k) => k !== 'updatedAt').join(', '),
        oldValue: '-',
        newValue: 'Diperbarui oleh Wali Murid',
        timestamp: serverTimestamp(),
      });
      const snap = await getDoc(doc(db, 'players', playerId));
      return normalizeDocData<Player>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `players/${playerId}`);
    }
  },

  async createChildIdentityChangeRequest(
    data: Partial<ChildIdentityChangeRequest>
  ): Promise<ChildIdentityChangeRequest> {
    const reqId = makeSafeId('idr');
    const payload = {
      id: reqId,
      parentId: auth.currentUser?.uid || data.parentId || '',
      parentName: truncateStr(data.parentName || '', 120),
      playerId: truncateStr(data.playerId || '', 128),
      playerName: truncateStr(data.playerName || '', 120),
      field: data.field || 'fullName',
      currentValue: truncateStr(data.currentValue || '-', 200),
      proposedValue: truncateStr(data.proposedValue || '', 200),
      reason: truncateStr(data.reason || 'Perubahan data identitas', 500),
      status: 'pending',
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'childIdentityChangeRequests', reqId), payload);
      const snap = await getDoc(doc(db, 'childIdentityChangeRequests', reqId));
      return normalizeDocData<ChildIdentityChangeRequest>(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `childIdentityChangeRequests/${reqId}`);
    }
  },

  async approveChildIdentityChangeRequest(
    id: string,
    adminName = 'Admin'
  ): Promise<ChildIdentityChangeRequest> {
    const ref = doc(db, 'childIdentityChangeRequests', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Permintaan perubahan identitas tidak ditemukan.');
    const req = normalizeDocData<ChildIdentityChangeRequest>(snap.data());
    if (req.status === 'approved') {
      return req;
    }
    if (!ALLOWED_IDENTITY_CHANGE_FIELDS.has(req.field)) {
      throw new Error(`Kolom identitas "${req.field}" tidak diizinkan untuk diubah melalui pengajuan ini.`);
    }

    try {
      const playerUpdate: Record<string, any> = {
        [req.field]: req.proposedValue,
        updatedAt: serverTimestamp(),
      };
      if (req.field === 'birthDate') {
        playerUpdate.birthYear = normalizeBirthYear(req.proposedValue);
      }

      const batch = writeBatch(db);
      batch.update(doc(db, 'players', req.playerId), playerUpdate);
      batch.update(ref, {
        status: 'approved',
        reviewedAt: new Date().toISOString(),
        reviewedBy: truncateStr(adminName, 120),
      });

      const logId = makeSafeId('audit');
      batch.set(doc(db, 'parentAuditLogs', logId), {
        id: logId,
        parentId: req.parentId,
        parentName: req.parentName || 'Wali',
        playerId: req.playerId,
        playerName: req.playerName || req.playerId,
        action: 'APPROVE_IDENTITY_CHANGE',
        fieldChanged: req.field,
        oldValue: req.currentValue,
        newValue: req.proposedValue,
        timestamp: serverTimestamp(),
        notes: `Disetujui oleh ${adminName}`,
      });

      await batch.commit();
      const updated = await getDoc(ref);
      return normalizeDocData<ChildIdentityChangeRequest>(updated.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `childIdentityChangeRequests/${id}`);
    }
  },

  async rejectChildIdentityChangeRequest(
    id: string,
    adminNotes: string,
    adminName = 'Admin'
  ): Promise<ChildIdentityChangeRequest> {
    try {
      const ref = doc(db, 'childIdentityChangeRequests', id);
      await updateDoc(ref, {
        status: 'rejected',
        adminNotes: truncateStr(adminNotes, 500),
        reviewedAt: new Date().toISOString(),
        reviewedBy: truncateStr(adminName, 120),
      });
      const updated = await getDoc(ref);
      return normalizeDocData<ChildIdentityChangeRequest>(updated.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `childIdentityChangeRequests/${id}`);
    }
  },

  // --- Backup & Reset ---
  async resetAcademyData(): Promise<void> {
    try {
      const collectionsToClear = [
        'players',
        'playerRegistrations',
        'trainingSessions',
        'attendanceRecords',
        'trainingLoadRecords',
        'evaluations',
        'motorTestResults',
        'ltadGoals',
        'promotionReviews',
        'matches',
        'coachAttendances',
        'coachEducationProgress',
        'academyEvents',
        'coachProfiles',
        'coachBoards',
        'coachLogbooks',
        'parentInviteCodes',
        'parentLinkRequests',
        'childIdentityChangeRequests',
        'parentAuditLogs',
      ];
      for (const colName of collectionsToClear) {
        const snap = await getDocs(collection(db, colName));
        if (!snap.empty) {
          for (let i = 0; i < snap.docs.length; i += 400) {
            const batch = writeBatch(db);
            snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
            await batch.commit();
          }
        }
      }
      await ensureDefaultCatalogsInFirestore();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'academy-reset');
    }
  },

  async restoreBackup(
    backupData: any,
    mode: 'replace' | 'merge' = 'replace'
  ): Promise<{
    restoredPlayersCount: number;
    restoredRegistrationsCount: number;
    restoredSessionsCount: number;
  }> {
    try {
      if (mode === 'replace') {
        await firestoreDb.resetAcademyData();
      }

      const ops: Array<{ col: string; id: string; payload: Record<string, any> }> = [];

      if (Array.isArray(backupData.teams)) {
        for (const t of backupData.teams) {
          if (!t?.id) continue;
          const id = sanitizeId(t.id);
          ops.push({
            col: 'teams',
            id,
            payload: cleanObject(
              { ...t, id, active: t.active ?? true, weeklySessionsCount: Number(t.weeklySessionsCount) || 3 },
              ['id', 'code', 'name', 'ageGroup', 'format', 'weeklySessionsCount', 'description', 'active'],
              { id: 64, code: 40, name: 120, ageGroup: 80, format: 20, description: 600 }
            ),
          });
        }
      }

      if (Array.isArray(backupData.motorTests)) {
        for (const m of backupData.motorTests) {
          if (!m?.id) continue;
          const id = sanitizeId(m.id);
          ops.push({
            col: 'motorTests',
            id,
            payload: cleanObject(
              { ...m, id, higherIsBetter: Boolean(m.higherIsBetter) },
              ['id', 'name', 'category', 'objective', 'protocol', 'unit', 'equipment', 'higherIsBetter'],
              { id: 64, name: 120, category: 60, objective: 400, protocol: 800, unit: 40, equipment: 200 }
            ),
          });
        }
      }

      const playersList = Array.isArray(backupData.players) ? backupData.players : [];
      for (const p of playersList) {
        if (!p?.id || !p?.fullName) continue;
        const id = sanitizeId(p.id);
        ops.push({
          col: 'players',
          id,
          payload: cleanObject(
            {
              ...p,
              id,
              birthYear: Number(p.birthYear) || new Date(p.birthDate || '2016-01-01').getFullYear() || 2016,
              teamId: p.teamId || 'team-b',
              primaryPosition: p.primaryPosition || 'Gelandang Tengah (Central Midfield)',
              status: p.status === 'archived' ? 'archived' : 'active',
              createdAt: p.createdAt || new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            PLAYER_KEYS,
            PLAYER_LIMITS
          ),
        });
      }

      const regsList = Array.isArray(backupData.playerRegistrations) ? backupData.playerRegistrations : [];
      for (const r of regsList) {
        if (!r?.id || !r?.fullName) continue;
        const id = sanitizeId(r.id);
        ops.push({
          col: 'playerRegistrations',
          id,
          payload: cleanObject(
            {
              ...r,
              id,
              registrationNumber: r.registrationNumber || `REG-${id}`,
              status: r.status || 'pending',
              createdAt: r.createdAt || new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            REGISTRATION_KEYS,
            REGISTRATION_LIMITS
          ),
        });
      }

      const sessionsList = Array.isArray(backupData.trainingSessions) ? backupData.trainingSessions : [];
      for (const s of sessionsList) {
        if (!s?.id) continue;
        const id = sanitizeId(s.id);
        ops.push({
          col: 'trainingSessions',
          id,
          payload: cleanObject(
            {
              ...s,
              id,
              status: s.status || 'scheduled',
              createdAt: s.createdAt || new Date().toISOString(),
            },
            [
              'id', 'date', 'time', 'teamId', 'coachName', 'focus', 'objective',
              'drillDescription', 'plannedDurationMinutes', 'actualDurationMinutes',
              'equipment', 'location', 'evaluationNotes', 'status', 'createdAt',
            ],
            {
              id: 128, date: 32, time: 40, teamId: 64, coachName: 120,
              focus: 120, objective: 400, drillDescription: 1000, equipment: 300, location: 160, evaluationNotes: 800,
            }
          ),
        });
      }

      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        ops.slice(i, i + 400).forEach((op) => {
          batch.set(doc(db, op.col, op.id), op.payload, { merge: mode === 'merge' });
        });
        await batch.commit();
      }

      return {
        restoredPlayersCount: playersList.length,
        restoredRegistrationsCount: regsList.length,
        restoredSessionsCount: sessionsList.length,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'academy-restore-backup');
    }
  },
};

export function subscribeToAppVersionFirestore(
  onVersionUpdate: (data: {
    version: string;
    buildNumber?: number;
    releaseDate?: string;
    changelog?: string[];
    mandatory?: boolean;
    minimumSupportedVersion?: string;
    androidApk?: any;
    iosNative?: any;
    updatedBy?: string;
    updatedAt?: string;
  }) => void,
  options?: {
    onMissing?: () => void;
    onError?: (error: Error) => void;
  }
): () => void {
  const ref = doc(db, 'appConfig', 'version');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        options?.onMissing?.();
        return;
      }
      const data = normalizeDocData<any>(snap.data());
      if (data && typeof data.version === 'string' && data.version.trim()) {
        onVersionUpdate({
          version: data.version.trim(),
          buildNumber: typeof data.buildNumber === 'number' ? data.buildNumber : undefined,
          releaseDate: typeof data.releaseDate === 'string' ? data.releaseDate : undefined,
          changelog: Array.isArray(data.changelog) ? data.changelog : undefined,
          mandatory: Boolean(data.mandatory),
          minimumSupportedVersion:
            typeof data.minimumSupportedVersion === 'string' ? data.minimumSupportedVersion : undefined,
          androidApk:
            data.androidApk && typeof data.androidApk === 'object' ? data.androidApk : undefined,
          iosNative:
            data.iosNative && typeof data.iosNative === 'object' ? data.iosNative : undefined,
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
        });
      } else {
        options?.onMissing?.();
      }
    },
    (err) => {
      // Non-fatal: app falls back seamlessly to /api/app-version when rules aren't deployed or offline
      options?.onError?.(err instanceof Error ? err : new Error(String(err || 'Firestore error')));
    }
  );
}

export async function publishAppVersionToFirestore(manifest: {
  version: string;
  buildNumber: number;
  releaseDate: string;
  changelog: string[];
  mandatory: boolean;
  minimumSupportedVersion?: string;
  androidApk?: {
    appId?: string;
    latestVersionName: string;
    latestVersionCode: number;
    minSupportedVersionCode: number;
    apkUrl: string;
    distributionChannel: 'google_play' | 'signed_apk' | 'pwa_twa';
    sha256?: string;
    expectedSignerSha256?: string;
    fileSizeBytes?: number;
    releaseNotes?: string;
  };
  iosNative?: {
    latestVersion: string;
    appStoreUrl: string;
    distributionChannel: 'app_store' | 'pwa_safari';
    releaseNotes?: string;
  };
  updatedBy: string;
  updatedAt: string;
}): Promise<boolean> {
  if (!auth.currentUser) return false;
  try {
    const cleanAndroid = manifest.androidApk
      ? {
          ...(manifest.androidApk.appId ? { appId: manifest.androidApk.appId } : {}),
          latestVersionName: manifest.androidApk.latestVersionName,
          latestVersionCode: manifest.androidApk.latestVersionCode,
          minSupportedVersionCode: manifest.androidApk.minSupportedVersionCode,
          apkUrl: manifest.androidApk.apkUrl || '',
          distributionChannel: manifest.androidApk.distributionChannel,
          ...(manifest.androidApk.sha256 ? { sha256: manifest.androidApk.sha256 } : {}),
          ...(manifest.androidApk.expectedSignerSha256
            ? { expectedSignerSha256: manifest.androidApk.expectedSignerSha256 }
            : {}),
          ...(manifest.androidApk.fileSizeBytes
            ? { fileSizeBytes: manifest.androidApk.fileSizeBytes }
            : {}),
          ...(manifest.androidApk.releaseNotes
            ? { releaseNotes: manifest.androidApk.releaseNotes }
            : {}),
        }
      : undefined;

    const cleanIos = manifest.iosNative
      ? {
          latestVersion: manifest.iosNative.latestVersion,
          appStoreUrl: manifest.iosNative.appStoreUrl || '',
          distributionChannel: manifest.iosNative.distributionChannel,
          ...(manifest.iosNative.releaseNotes
            ? { releaseNotes: manifest.iosNative.releaseNotes }
            : {}),
        }
      : undefined;

    await setDoc(
      doc(db, 'appConfig', 'version'),
      {
        id: 'version',
        version: manifest.version,
        buildNumber: manifest.buildNumber,
        releaseDate: manifest.releaseDate,
        changelog: manifest.changelog.slice(0, 20),
        mandatory: Boolean(manifest.mandatory),
        ...(manifest.minimumSupportedVersion
          ? { minimumSupportedVersion: manifest.minimumSupportedVersion }
          : {}),
        ...(cleanAndroid ? { androidApk: cleanAndroid } : {}),
        ...(cleanIos ? { iosNative: cleanIos } : {}),
        updatedBy: manifest.updatedBy.slice(0, 120),
        updatedAt: manifest.updatedAt,
      },
      { merge: true }
    );
    return true;
  } catch {
    // Non-fatal: server /api/app-version remains the authoritative source until Firestore rules are deployed
    return false;
  }
}

