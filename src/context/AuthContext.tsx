import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  onIdTokenChanged,
  signInWithPopup,
  signInWithRedirect,
  User as FirebaseUser,
} from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { User, UserRole, Player, PlayerRegistration } from '../types/database.ts';
import {
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  AUTH_USER_OBJECT_KEY,
  clearDatabaseCache,
} from '../services/api.ts';
import { auth, db, googleProvider } from '../lib/firebase.ts';
import {
  consumeGoogleRedirectResult,
  firestoreDb,
  getCurrentFirebaseIdToken,
  GoogleSignInOptions,
  MASTER_ADMIN_EMAIL,
  MASTER_ADMIN_NAME,
  normalizeDocData,
  registerParentWithAthleteFirestore,
  resolveOrCreateUserFromFirebaseAuth,
  savePendingGoogleRedirectOptions,
  signInWithGoogleFirebase,
  signOutFirebase,
} from '../services/firestoreDb.ts';
import { safeStorage } from '../utils/safeStorage.ts';
import {
  isPendingCoachUser,
  LoginPortalTab,
  validateLoginTabAccess,
} from '../utils/authRoleRouting.ts';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';

interface AuthContextType {
  currentUser: User | null;
  usersList: User[];
  staffInvitesList: User[];
  firebaseUser: FirebaseUser | null;
  isAuthLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isHeadCoach: boolean;
  isAssistantCoach: boolean;
  isCoach: boolean;
  isParent: boolean;
  isPendingVerification: boolean;
  isPendingCoachApproval: boolean;
  isRolePreviewActive: boolean;
  linkedPlayerIds: string[];
  canManagePlayers: boolean;
  canManageSessions: boolean;
  canViewGuardianContact: boolean;
  canManageSystem: boolean;
  canFinalizePromotion: boolean;
  canDeleteCoachingRecords: boolean;
  // Auth operations
  redirectAuthError: { message: string; tab?: LoginPortalTab } | null;
  clearRedirectAuthError: () => void;
  loginWithGoogle: (options?: GoogleSignInOptions) => Promise<User>;
  connectGoogleForRegistration: () => Promise<FirebaseUser>;
  setDeferAuthRedirect: (defer: boolean) => void;
  login: (email: string, password?: string) => Promise<User>;
  loginParent: (email: string, password?: string) => Promise<User>;
  registerParentWithAthlete: (
    data: {
      parent: {
        name: string;
        email: string;
        password?: string;
        phone?: string;
        relationship?: string;
        avatarUrl?: string;
      };
      athlete?: {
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
      };
      athletes?: Array<{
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
    },
    options?: { autoLogin?: boolean }
  ) => Promise<{
    user: User;
    player?: Player;
    players?: Player[];
    registration: PlayerRegistration;
    registrations?: PlayerRegistration[];
    token: string;
  }>;
  registerCoach: (data: {
    name: string;
    email?: string;
    password?: string;
    role?: 'head_coach' | 'assistant_coach';
    assignedTeamId?: string;
    phone?: string;
    avatarUrl?: string;
  }) => Promise<{ user: User; token: string; isPendingApproval?: boolean }>;
  activateUserSession: (user: User, token?: string) => void;
  addAthleteForParent: (athleteData: {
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
  }) => Promise<{ player?: Player; registration: PlayerRegistration; user: User }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  // Role preview for admin only
  loginAs: (userId: string) => void;
  switchRole: (role: UserRole) => void;
  resetRolePreview: () => void;
  // User & Staff management
  updateCurrentUser: (updates: Partial<User>) => Promise<User>;
  updateUser: (id: string, updates: Partial<User>) => Promise<User>;
  createUser: (userData: Partial<User>) => Promise<User>;
  deleteStaffInvite: (inviteId: string) => Promise<boolean>;
  deleteUser: (id: string) => Promise<boolean>;
  approveCoachUser: (
    userId: string,
    role?: 'head_coach' | 'assistant_coach'
  ) => Promise<User>;
  rejectCoachUser: (userId: string, reason?: string) => Promise<User>;
  reloadUsers: () => Promise<User[]>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function normalizeUserRecord(u: User): User {
  if (u.email?.trim().toLowerCase() === MASTER_ADMIN_EMAIL) {
    return {
      ...u,
      name: MASTER_ADMIN_NAME,
      role: 'admin',
      status: 'approved',
    };
  }
  return u;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [actualUser, setActualUser] = useState<User | null>(null);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [staffInvitesList, setStaffInvitesList] = useState<User[]>([]);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [redirectAuthError, setRedirectAuthError] = useState<{
    message: string;
    tab?: LoginPortalTab;
  } | null>(null);

  const deferAuthRedirectRef = useRef<boolean>(false);
  const activeAuthFlowPromiseRef = useRef<Promise<unknown> | null>(null);
  const resolvedByActiveFlowRef = useRef<{ uid: string; user: User } | null>(null);

  const clearRedirectAuthError = () => setRedirectAuthError(null);

  const setDeferAuthRedirect = (defer: boolean) => {
    deferAuthRedirectRef.current = defer;
  };

  useEffect(() => {
    let unsubOwnDoc: (() => void) | null = null;
    let unsubUsersCol: (() => void) | null = null;
    let isMounted = true;
    let authEventSeq = 0;
    let redirectHandled = false;

    const cleanupFirestoreSubs = () => {
      if (unsubOwnDoc) {
        unsubOwnDoc();
        unsubOwnDoc = null;
      }
      if (unsubUsersCol) {
        unsubUsersCol();
        unsubUsersCol = null;
      }
    };

    // Kick off redirect recovery once on mount; onAuthStateChanged awaits this before resolving profiles
    const redirectPromise = consumeGoogleRedirectResult().catch(() => null);

    // Automatically refresh cached Firebase ID Token whenever Firebase SDK rotates it
    const unsubIdToken = onIdTokenChanged(auth, async (fbUser) => {
      if (!fbUser) {
        safeStorage.removeItem(AUTH_TOKEN_KEY);
        return;
      }
      try {
        const freshToken = await fbUser.getIdToken();
        if (freshToken) {
          safeStorage.setItem(AUTH_TOKEN_KEY, freshToken);
        }
      } catch {
        // ignore transient refresh failure
      }
    });

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      const seq = ++authEventSeq;
      cleanupFirestoreSubs();

      // 1. Always wait for redirect result consumption first to prevent racing against onAuthStateChanged
      const redirectOutcome = !redirectHandled ? await redirectPromise : null;
      redirectHandled = true;
      if (!isMounted || seq !== authEventSeq) return;

      if (redirectOutcome) {
        if (redirectOutcome.error) {
          setRedirectAuthError({
            message: formatUserErrorMessage(
              redirectOutcome.error,
              'Autentikasi Google melalui redirect gagal. Pastikan domain terdaftar di Firebase Authentication atau buka di Chrome/Safari.'
            ),
            tab: redirectOutcome.loginTab,
          });
          if (isMounted && seq === authEventSeq) {
            setIsAuthLoading(false);
          }
          return;
        }
        if (redirectOutcome.firebaseUser) {
          setFirebaseUser(redirectOutcome.firebaseUser);
        }
        if (redirectOutcome.forRegistration) {
          deferAuthRedirectRef.current = true;
        } else if (redirectOutcome.user) {
          const candidate = normalizeUserRecord(redirectOutcome.user);
          const tabCheck = validateLoginTabAccess(candidate, redirectOutcome.loginTab);
          if (!tabCheck.allowed) {
            setRedirectAuthError({
              message:
                tabCheck.errorMessage ||
                'Akun Google Anda tidak sesuai dengan portal yang dipilih.',
              tab: redirectOutcome.loginTab,
            });
            setActualUser(null);
            setPreviewRole(null);
            setFirebaseUser(null);
            setUsersList([]);
            setStaffInvitesList([]);
            safeStorage.removeItem(AUTH_USER_KEY);
            safeStorage.removeItem(AUTH_TOKEN_KEY);
            safeStorage.removeItem(AUTH_USER_OBJECT_KEY);
            await signOutFirebase();
            if (isMounted && seq === authEventSeq) {
              setIsAuthLoading(false);
            }
            return;
          }
        }
      }

      // 2. If a popup login/registration flow is currently in progress, wait for it to finish
      if (activeAuthFlowPromiseRef.current) {
        await activeAuthFlowPromiseRef.current.catch(() => null);
        if (!isMounted || seq !== authEventSeq) return;
        if (fbUser && auth.currentUser?.uid !== fbUser.uid) {
          setIsAuthLoading(false);
          return;
        }
      }

      setFirebaseUser(fbUser);

      if (!fbUser) {
        setActualUser(null);
        setPreviewRole(null);
        setUsersList([]);
        setStaffInvitesList([]);
        safeStorage.removeItem(AUTH_USER_KEY);
        safeStorage.removeItem(AUTH_TOKEN_KEY);
        safeStorage.removeItem(AUTH_USER_OBJECT_KEY);
        setIsAuthLoading(false);
        return;
      }

      // If parent registration wizard explicitly deferred auto-login until Step 4 is confirmed
      if (deferAuthRedirectRef.current) {
        try {
          const idToken = await fbUser.getIdToken();
          if (idToken) safeStorage.setItem(AUTH_TOKEN_KEY, idToken);
        } catch {
          // ignore
        }
        if (isMounted && seq === authEventSeq) {
          setIsAuthLoading(false);
        }
        return;
      }

      try {
        let resolved: User;
        if (
          redirectOutcome &&
          !redirectOutcome.forRegistration &&
          redirectOutcome.user &&
          redirectOutcome.firebaseUser?.uid === fbUser.uid
        ) {
          resolved = normalizeUserRecord(redirectOutcome.user);
        } else if (resolvedByActiveFlowRef.current?.uid === fbUser.uid) {
          resolved = resolvedByActiveFlowRef.current.user;
          resolvedByActiveFlowRef.current = null;
        } else {
          resolved = normalizeUserRecord(
            await resolveOrCreateUserFromFirebaseAuth(fbUser)
          );
        }

        const idToken = await fbUser.getIdToken();
        if (!isMounted || seq !== authEventSeq || auth.currentUser?.uid !== fbUser.uid) {
          return;
        }

        setActualUser(resolved);
        safeStorage.setItem(AUTH_USER_KEY, resolved.id);
        safeStorage.setItem(AUTH_USER_OBJECT_KEY, JSON.stringify(resolved));
        if (idToken) {
          safeStorage.setItem(AUTH_TOKEN_KEY, idToken);
        }

        // Real-time listener on the user's own Firestore profile
        unsubOwnDoc = onSnapshot(
          doc(db, 'users', fbUser.uid),
          (snap) => {
            if (snap.exists() && isMounted && auth.currentUser?.uid === fbUser.uid) {
              const updated = normalizeUserRecord(
                normalizeDocData<User>({ id: snap.id, ...snap.data() })
              );
              setActualUser(updated);
              safeStorage.setItem(AUTH_USER_OBJECT_KEY, JSON.stringify(updated));
            }
          },
          (err) => {
            console.warn('Own user doc listener warning:', err?.message);
          }
        );

        // Only Administrator listens to full /users collection (PII isolation)
        if (resolved.role === 'admin') {
          unsubUsersCol = onSnapshot(
            collection(db, 'users'),
            (snapshot) => {
              const list = snapshot.docs.map((d) =>
                normalizeUserRecord(normalizeDocData<User>({ id: d.id, ...d.data() }))
              );
              setUsersList(list);
            },
            (err) => {
              console.warn('Users collection listener warning:', err?.message);
            }
          );

          firestoreDb.getStaffInvites().then(setStaffInvitesList).catch(() => {});
        } else {
          setUsersList([resolved]);
        }
      } catch (err) {
        console.error('Failed to resolve Firebase Auth user:', err);
      } finally {
        if (isMounted && seq === authEventSeq) {
          setIsAuthLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubIdToken();
      unsubAuth();
      cleanupFirestoreSubs();
    };
  }, []);

  const currentUser: User | null = actualUser
    ? previewRole && actualUser.role === 'admin'
      ? {
          ...actualUser,
          role: previewRole,
          assignedTeamId:
            previewRole === 'head_coach' || previewRole === 'assistant_coach'
              ? 'all'
              : actualUser.assignedTeamId,
        }
      : actualUser
    : null;

  const connectGoogleForRegistration = async (): Promise<FirebaseUser> => {
    deferAuthRedirectRef.current = true;
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (!credential.user) {
        throw new Error('Autentikasi Google dibatalkan.');
      }
      setFirebaseUser(credential.user);
      const idToken = await credential.user.getIdToken();
      if (idToken) safeStorage.setItem(AUTH_TOKEN_KEY, idToken);
      return credential.user;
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
  };

  const loginWithGoogle = async (options?: GoogleSignInOptions): Promise<User> => {
    setRedirectAuthError(null);
    const flowPromise = (async () => {
      deferAuthRedirectRef.current = false;
      const user = normalizeUserRecord(await signInWithGoogleFirebase(options));
      const validation = validateLoginTabAccess(user, options?.loginTab);
      if (!validation.allowed) {
        await signOutFirebase();
        setActualUser(null);
        setPreviewRole(null);
        setFirebaseUser(null);
        setUsersList([]);
        setStaffInvitesList([]);
        safeStorage.removeItem(AUTH_USER_KEY);
        safeStorage.removeItem(AUTH_TOKEN_KEY);
        safeStorage.removeItem(AUTH_USER_OBJECT_KEY);
        clearDatabaseCache();
        const err = new Error(
          validation.errorMessage || 'Akses portal tidak sesuai dengan akun Google Anda.'
        ) as Error & { code?: string };
        err.code = 'CFA_TAB_ROLE_MISMATCH';
        throw err;
      }

      const idToken = await getCurrentFirebaseIdToken();
      resolvedByActiveFlowRef.current = { uid: user.id, user };
      setActualUser(user);
      setPreviewRole(null);
      safeStorage.setItem(AUTH_USER_KEY, user.id);
      safeStorage.setItem(AUTH_USER_OBJECT_KEY, JSON.stringify(user));
      if (idToken) {
        safeStorage.setItem(AUTH_TOKEN_KEY, idToken);
      }
      return user;
    })();

    activeAuthFlowPromiseRef.current = flowPromise;
    try {
      return await flowPromise;
    } finally {
      if (activeAuthFlowPromiseRef.current === flowPromise) {
        activeAuthFlowPromiseRef.current = null;
      }
    }
  };

  const login = async (email: string, _password?: string): Promise<User> => {
    const cleanEmail = (email || '').trim().toLowerCase();
    // If Firebase user is already signed in with matching email, resolve immediately
    if (auth.currentUser && auth.currentUser.email?.trim().toLowerCase() === cleanEmail) {
      const user = normalizeUserRecord(await resolveOrCreateUserFromFirebaseAuth(auth.currentUser));
      setActualUser(user);
      setPreviewRole(null);
      return user;
    }
    // Otherwise launch Google Sign-In popup (Firebase Auth standard)
    const user = await loginWithGoogle();
    if (cleanEmail && user.email?.trim().toLowerCase() !== cleanEmail) {
      // Allow the signed-in Google account cleanly; no block needed unless strictly mismatch
    }
    return user;
  };

  const loginParent = async (email: string, password?: string): Promise<User> => {
    return login(email, password);
  };

  const registerParentWithAthlete = async (
    data: {
      parent: {
        name: string;
        email: string;
        password?: string;
        phone?: string;
        relationship?: string;
        avatarUrl?: string;
      };
      athlete?: any;
      athletes?: any[];
    },
    options?: { autoLogin?: boolean }
  ) => {
    const athletesArray = data.athletes || (data.athlete ? [data.athlete] : []);
    if (options?.autoLogin === false) {
      deferAuthRedirectRef.current = true;
    } else {
      deferAuthRedirectRef.current = false;
    }

    const res = await registerParentWithAthleteFirestore({
      parent: data.parent,
      athletes: athletesArray,
    });

    const idToken = (await getCurrentFirebaseIdToken()) || '';
    const userWithToken = { ...res.user };

    if (options?.autoLogin !== false) {
      setActualUser(userWithToken);
      safeStorage.setItem(AUTH_USER_KEY, userWithToken.id);
      safeStorage.setItem(AUTH_USER_OBJECT_KEY, JSON.stringify(userWithToken));
      if (idToken) {
        safeStorage.setItem(AUTH_TOKEN_KEY, idToken);
      }
    }

    return {
      user: userWithToken,
      player: res.player,
      players: res.players,
      registration: res.registration,
      registrations: res.registrations,
      token: idToken,
    };
  };

  const registerCoach = async (data: {
    name: string;
    email?: string;
    password?: string;
    role?: 'head_coach' | 'assistant_coach';
    assignedTeamId?: string;
    phone?: string;
    avatarUrl?: string;
  }) => {
    deferAuthRedirectRef.current = false;
    const user = await loginWithGoogle({
      preferredRole: data.role || 'head_coach',
      loginTab: 'coach',
      name: data.name,
      phone: data.phone,
      assignedTeamId: data.assignedTeamId || 'all',
    });

    const idToken = (await getCurrentFirebaseIdToken()) || '';
    return {
      user,
      token: idToken,
      isPendingApproval: isPendingCoachUser(user),
    };
  };

  const activateUserSession = (user: User, token?: string) => {
    deferAuthRedirectRef.current = false;
    const normalized = normalizeUserRecord(user);
    setActualUser(normalized);
    setPreviewRole(null);
    safeStorage.setItem(AUTH_USER_KEY, normalized.id);
    safeStorage.setItem(AUTH_USER_OBJECT_KEY, JSON.stringify(normalized));
    if (token && !token.startsWith('firebase_') && !token.startsWith('cfa_tok_')) {
      safeStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      getCurrentFirebaseIdToken()
        .then((fresh) => {
          if (fresh) safeStorage.setItem(AUTH_TOKEN_KEY, fresh);
        })
        .catch(() => {});
    }
  };

  const addAthleteForParent = async (athleteData: any) => {
    if (!actualUser) {
      throw new Error('Silakan masuk dengan akun Google Anda terlebih dahulu.');
    }
    const res = await registerParentWithAthleteFirestore({
      parent: {
        name: actualUser.name,
        email: actualUser.email,
        phone: actualUser.phone,
        relationship: actualUser.relationship,
      },
      athletes: [athleteData],
    });
    setActualUser(res.user);
    safeStorage.setItem(AUTH_USER_OBJECT_KEY, JSON.stringify(res.user));
    return { player: res.player, registration: res.registration, user: res.user };
  };

  const refreshUser = async () => {
    if (!auth.currentUser) return;
    try {
      const [resolvedRaw, freshToken] = await Promise.all([
        resolveOrCreateUserFromFirebaseAuth(auth.currentUser),
        auth.currentUser.getIdToken(true),
      ]);
      const resolved = normalizeUserRecord(resolvedRaw);
      setActualUser(resolved);
      safeStorage.setItem(AUTH_USER_KEY, resolved.id);
      safeStorage.setItem(AUTH_USER_OBJECT_KEY, JSON.stringify(resolved));
      if (freshToken) {
        safeStorage.setItem(AUTH_TOKEN_KEY, freshToken);
      }
    } catch (e) {
      console.warn('Failed to refresh user from Firebase:', e);
    }
  };

  const logout = async () => {
    deferAuthRedirectRef.current = false;
    resolvedByActiveFlowRef.current = null;
    setRedirectAuthError(null);
    await signOutFirebase();
    setActualUser(null);
    setPreviewRole(null);
    setFirebaseUser(null);
    setUsersList([]);
    setStaffInvitesList([]);
    safeStorage.removeItem(AUTH_USER_KEY);
    safeStorage.removeItem(AUTH_TOKEN_KEY);
    safeStorage.removeItem(AUTH_USER_OBJECT_KEY);
    clearDatabaseCache();
  };

  const loginAs = (userId: string) => {
    if (actualUser && userId === actualUser.id) {
      setPreviewRole(null);
    }
  };

  const switchRole = (role: UserRole) => {
    if (actualUser?.role === 'admin') {
      setPreviewRole(role === 'admin' ? null : role);
    }
  };

  const resetRolePreview = () => {
    setPreviewRole(null);
  };

  const updateCurrentUser = async (updates: Partial<User>): Promise<User> => {
    if (!actualUser) throw new Error('Tidak ada pengguna yang aktif.');
    return updateUser(actualUser.id, updates);
  };

  const updateUser = async (id: string, updates: Partial<User>): Promise<User> => {
    const updated = normalizeUserRecord(await firestoreDb.updateUser(id, updates));
    setUsersList((prev) => prev.map((u) => (u.id === id ? updated : u)));
    if (actualUser && actualUser.id === id) {
      setActualUser(updated);
    }
    return updated;
  };

  const createUser = async (userData: Partial<User>): Promise<User> => {
    const emailLower = (userData.email || '').trim().toLowerCase();
    const existing = usersList.find((u) => u.email?.trim().toLowerCase() === emailLower);
    if (existing) {
      const updated = await updateUser(existing.id, userData);
      if (
        (userData.role === 'parent' || existing.role === 'parent') &&
        Array.isArray(userData.linkedPlayerIds) &&
        userData.linkedPlayerIds.length > 0
      ) {
        const adminName = actualUser?.name || MASTER_ADMIN_NAME;
        for (const pid of userData.linkedPlayerIds) {
          await firestoreDb.linkParentDirect(existing.id, pid, adminName);
        }
      }
      if (actualUser?.role === 'admin') {
        const invites = await firestoreDb.getStaffInvites();
        setStaffInvitesList(invites);
      }
      return updated;
    }
    const invite = await firestoreDb.createStaffInvite(userData);
    setStaffInvitesList((prev) => {
      const idx = prev.findIndex(
        (item) => item.id === invite.id || item.email?.trim().toLowerCase() === emailLower
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = invite;
        return next;
      }
      return [invite, ...prev];
    });
    return invite;
  };

  const deleteStaffInvite = async (inviteId: string): Promise<boolean> => {
    const ok = await firestoreDb.deleteStaffInvite(inviteId);
    if (ok) {
      setStaffInvitesList((prev) => prev.filter((inv) => inv.id !== inviteId));
    }
    return ok;
  };

  const deleteUser = async (id: string): Promise<boolean> => {
    const ok = await firestoreDb.deleteUser(id);
    if (ok) {
      setUsersList((prev) => prev.filter((u) => u.id !== id));
      if (actualUser?.id === id) {
        await logout();
      }
    }
    return ok;
  };

  const approveCoachUser = async (
    userId: string,
    role: 'head_coach' | 'assistant_coach' = 'head_coach'
  ): Promise<User> => {
    const updated = await firestoreDb.approveCoachUser(
      userId,
      role,
      actualUser?.name || MASTER_ADMIN_NAME
    );
    setUsersList((prev) => prev.map((u) => (u.id === userId ? updated : u)));
    return updated;
  };

  const rejectCoachUser = async (
    userId: string,
    reason = 'Pendaftaran staf pelatih belum disetujui Administrator.'
  ): Promise<User> => {
    const updated = await firestoreDb.rejectCoachUser(userId, reason);
    setUsersList((prev) => prev.map((u) => (u.id === userId ? updated : u)));
    return updated;
  };

  const reloadUsers = async (): Promise<User[]> => {
    if (actualUser?.role === 'admin') {
      const users = (await firestoreDb.getUsers()).map(normalizeUserRecord);
      setUsersList(users);
      const invites = await firestoreDb.getStaffInvites();
      setStaffInvitesList(invites);
      return users;
    }
    return actualUser ? [actualUser] : [];
  };

  const isAuthenticated = Boolean(currentUser);
  const role = currentUser?.role;
  const isAdmin = role === 'admin';
  const isHeadCoach = role === 'head_coach';
  const isAssistantCoach = role === 'assistant_coach';
  const isCoach = isHeadCoach || isAssistantCoach;
  const isParent = role === 'parent';
  const isPendingCoachApproval = isPendingCoachUser(currentUser);
  const isPendingVerification = isParent && currentUser?.status === 'pending' && !isPendingCoachApproval;
  const linkedPlayerIds = currentUser?.linkedPlayerIds || [];

  // Strict 3-tier access separation:
  // - Administrator: Master roster CRUD, verification, parent PII/contact, user & system governance
  // - Head/Assistant Coach: Coaching sessions, attendance, training load, evaluations, motor tests, LTAD
  // - Parent: Linked children view & own profile only
  const canManagePlayers = isAdmin && isAuthenticated;
  const canManageSessions = !isParent && isAuthenticated;
  const canViewGuardianContact = isAdmin && isAuthenticated;
  const canManageSystem = isAdmin && isAuthenticated;
  const canFinalizePromotion = (isAdmin || isHeadCoach) && isAuthenticated;
  const canDeleteCoachingRecords = (isAdmin || isHeadCoach) && isAuthenticated;

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        usersList,
        staffInvitesList,
        firebaseUser,
        isAuthLoading,
        isAuthenticated,
        isAdmin,
        isHeadCoach,
        isAssistantCoach,
        isCoach,
        isParent,
        isPendingVerification,
        isPendingCoachApproval,
        isRolePreviewActive: Boolean(previewRole && actualUser?.role === 'admin'),
        linkedPlayerIds,
        canManagePlayers,
        canManageSessions,
        canViewGuardianContact,
        canManageSystem,
        canFinalizePromotion,
        canDeleteCoachingRecords,
        redirectAuthError,
        clearRedirectAuthError,
        loginWithGoogle,
        connectGoogleForRegistration,
        setDeferAuthRedirect,
        login,
        loginParent,
        registerParentWithAthlete,
        registerCoach,
        activateUserSession,
        addAthleteForParent,
        logout,
        refreshUser,
        loginAs,
        switchRole,
        resetRolePreview,
        updateCurrentUser,
        updateUser,
        createUser,
        deleteStaffInvite,
        deleteUser,
        approveCoachUser,
        rejectCoachUser,
        reloadUsers,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
