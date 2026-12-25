import React, { createContext, useContext, useEffect, useState, useMemo, useRef } from 'react';
import {
  AcademyDatabase,
  AcademyEvent,
  AttendanceRecord,
  CoachAttendanceRecord,
  CoachBoard,
  CoachEducationProgress,
  CoachLogbook,
  CoachProfile,
  LtadGoal,
  MotorTest,
  MotorTestResult,
  Player,
  PromotionReview,
  Team,
  TechnicalTacticalEvaluation,
  TrainingLoadRecord,
  TrainingSession,
  PlayerRegistration,
  ParentInviteCode,
  ParentLinkRequest,
  ParentAuditLog,
  ChildIdentityChangeRequest,
  MatchRecord,
} from '../types/database.ts';
import { createEmptyDatabase } from '../utils/initialData.ts';
import { useAuth } from './AuthContext.tsx';
import { auth } from '../lib/firebase.ts';
import { firestoreDb, subscribeToFirestoreDatabase } from '../services/firestoreDb.ts';
import { safeStorage } from '../utils/safeStorage.ts';
import { setActiveFirestoreSaveState } from '../utils/appUpdateEvaluator.ts';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';
import {
  formatWeekLabelId,
  getWeekStartIso,
  getWibNowParts,
  isSessionEligibleForParentRpe,
} from '../utils/academyAnalytics.ts';
import {
  getExplicitPlayerCategory,
  resolveCoachScope,
  resolveSessionCategory,
} from '../utils/playerCategories.ts';

interface DataContextType {
  database: AcademyDatabase;
  isLoading: boolean;
  error: string | null;
  syncStatus: 'connected' | 'syncing' | 'error' | 'offline';
  lastSyncedAt: Date | null;
  isSaving: boolean;
  refreshData: () => Promise<void>;
  seedDemo: () => Promise<void>;
  resetData: () => Promise<void>;
  injectRegisteredPlayerAndUser: (
    player: Player | Player[],
    user?: any,
    registrations?: PlayerRegistration[]
  ) => void;

  // Filters
  selectedTeamId: string;
  setSelectedTeamId: (teamId: string) => void;
  selectedDateRange: string;
  setSelectedDateRange: (range: string) => void;
  selectedBirthYear: string;
  setSelectedBirthYear: (year: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  // Entities
  players: Player[];
  activePlayers: Player[];
  archivedPlayers: Player[];
  teams: Team[];
  sessions: TrainingSession[];
  attendanceRecords: AttendanceRecord[];
  trainingLoads: TrainingLoadRecord[];
  evaluations: TechnicalTacticalEvaluation[];
  motorTests: MotorTest[];
  motorTestResults: MotorTestResult[];
  ltadGoals: LtadGoal[];
  promotionReviews: PromotionReview[];
  matches: MatchRecord[];
  coachAttendances: CoachAttendanceRecord[];
  coachEducationProgress: CoachEducationProgress[];
  academyEvents: AcademyEvent[];
  coachProfiles: CoachProfile[];
  coachBoards: CoachBoard[];
  coachLogbooks: CoachLogbook[];
  registrations: PlayerRegistration[];
  pendingRegistrationsCount: number;

  // Parent Portal Entities
  parentInviteCodes: ParentInviteCode[];
  parentLinkRequests: ParentLinkRequest[];
  parentAuditLogs: ParentAuditLog[];
  childIdentityChangeRequests: ChildIdentityChangeRequest[];
  pendingLinkRequestsCount: number;
  pendingIdentityRequestsCount: number;

  // Mutators
  createPlayer: (p: Partial<Player>) => Promise<Player>;
  updatePlayer: (id: string, p: Partial<Player>) => Promise<Player>;
  archivePlayer: (id: string, archive: boolean) => Promise<Player>;
  deletePlayer: (id: string) => Promise<boolean>;
  importPlayersCsv: (players: Partial<Player>[]) => Promise<{ count: number; players: Player[] }>;

  // Self-Service Registrations Mutators
  createRegistration: (data: Partial<PlayerRegistration>) => Promise<PlayerRegistration>;
  updateRegistration: (id: string, updates: Partial<PlayerRegistration>) => Promise<PlayerRegistration>;
  approveRegistration: (
    id: string,
    options: { teamId: string; adminNotes?: string; reviewerName: string; overrideDuplicate?: boolean }
  ) => Promise<{ registration: PlayerRegistration; player: Player }>;
  rejectRegistration: (
    id: string,
    options: { reason: string; reviewerName: string }
  ) => Promise<PlayerRegistration>;
  requestRevisionRegistration: (
    id: string,
    options: { notes: string; reviewerName: string }
  ) => Promise<PlayerRegistration>;
  deleteRegistration: (id: string) => Promise<boolean>;
  checkDuplicatePlayer: (
    fullName: string,
    birthDate: string
  ) => Promise<{ isDuplicate: boolean; matchedPlayer?: Player; message?: string }>;

  createSession: (s: Partial<TrainingSession>) => Promise<TrainingSession>;
  updateSession: (id: string, s: Partial<TrainingSession>) => Promise<TrainingSession>;
  deleteSession: (id: string) => Promise<boolean>;

  saveAttendanceBatch: (
    sessionId: string,
    records: Array<{
      playerId: string;
      status: AttendanceRecord['status'];
      actualMinutes: number;
      notes?: string;
    }>
  ) => Promise<void>;

  saveTrainingLoadBatch: (
    sessionId: string,
    records: Array<{
      playerId: string;
      actualDurationMinutes: number;
      rpe: number | null;
      playerResponseNotes?: string;
    }>
  ) => Promise<void>;

  saveParentTrainingRpe: (params: {
    sessionId: string;
    playerId: string;
    actualDurationMinutes: number;
    rpe: number;
    playerResponseNotes?: string;
  }) => Promise<TrainingLoadRecord>;

  reviseTrainingLoadRecord: (params: {
    recordId: string;
    newRpe: number;
    newDurationMinutes: number;
    playerResponseNotes?: string;
    reason?: string;
  }) => Promise<TrainingLoadRecord>;

  saveEvaluation: (data: Partial<TechnicalTacticalEvaluation>, id?: string) => Promise<void>;
  togglePublishEvaluation: (id: string, published: boolean) => Promise<void>;
  deleteEvaluation: (id: string) => Promise<void>;

  saveMotorTestResult: (data: Partial<MotorTestResult>, id?: string) => Promise<void>;
  togglePublishMotorTestResult: (id: string, published: boolean) => Promise<void>;
  deleteMotorTestResult: (id: string) => Promise<void>;

  saveLtadGoal: (data: Partial<LtadGoal>, id?: string) => Promise<void>;
  togglePublishLtadGoal: (id: string, published: boolean) => Promise<void>;
  deleteLtadGoal: (id: string) => Promise<void>;

  savePromotionReview: (data: Partial<PromotionReview>, id?: string) => Promise<void>;
  deletePromotionReview: (id: string) => Promise<void>;

  // Matches & Academy Events
  saveMatch: (data: Partial<MatchRecord>, id?: string) => Promise<MatchRecord>;
  deleteMatch: (id: string) => Promise<boolean>;
  saveAcademyEvent: (data: Partial<AcademyEvent>, id?: string) => Promise<AcademyEvent>;
  deleteAcademyEvent: (id: string) => Promise<boolean>;

  // Coach Attendance, Education & Directory
  saveCoachAttendance: (data: Partial<CoachAttendanceRecord>, id?: string) => Promise<CoachAttendanceRecord>;
  deleteCoachAttendance: (id: string) => Promise<boolean>;
  saveEducationProgress: (
    data: Partial<CoachEducationProgress> & { userId: string; moduleId: string; category: string }
  ) => Promise<CoachEducationProgress>;
  saveCoachProfile: (data: Partial<CoachProfile>, id?: string) => Promise<CoachProfile>;
  deleteCoachProfile: (id: string) => Promise<boolean>;
  saveCoachBoard: (data: Partial<CoachBoard>, id?: string) => Promise<CoachBoard>;
  deleteCoachBoard: (id: string) => Promise<boolean>;
  saveCoachLogbook: (data: Partial<CoachLogbook>, id?: string) => Promise<CoachLogbook>;
  reviewCoachLogbook: (params: {
    id: string;
    status: 'Lengkap' | 'Perlu revisi';
    adminFeedback: string;
  }) => Promise<CoachLogbook>;
  deleteCoachLogbook: (id: string) => Promise<boolean>;

  // Team Mutators
  createTeam: (t: Partial<Team>) => Promise<Team>;
  updateTeam: (id: string, t: Partial<Team>) => Promise<Team>;
  deleteTeam: (id: string) => Promise<boolean>;

  // Motor Test Protocol Mutators
  createMotorTest: (t: Partial<MotorTest>) => Promise<MotorTest>;
  updateMotorTest: (id: string, t: Partial<MotorTest>) => Promise<MotorTest>;
  deleteMotorTest: (id: string) => Promise<boolean>;

  // Parent Portal Mutators
  createParentInviteCode: (playerId: string, createdBy?: string, relationship?: string) => Promise<ParentInviteCode>;
  submitParentLinkRequest: (data: any) => Promise<ParentLinkRequest>;
  approveParentLinkRequest: (id: string, adminName?: string) => Promise<ParentLinkRequest>;
  rejectParentLinkRequest: (id: string, reason: string, adminName?: string) => Promise<ParentLinkRequest>;
  linkParentDirect: (parentId: string, playerId: string, adminName?: string) => Promise<boolean>;
  unlinkParentDirect: (parentId: string, playerId: string, adminName?: string) => Promise<boolean>;
  parentUpdateChildBasicInfo: (parentId: string, playerId: string, updates: any) => Promise<Player>;
  createChildIdentityChangeRequest: (data: any) => Promise<ChildIdentityChangeRequest>;
  approveChildIdentityChangeRequest: (id: string, adminName?: string) => Promise<ChildIdentityChangeRequest>;
  rejectChildIdentityChangeRequest: (id: string, adminNotes: string, adminName?: string) => Promise<ChildIdentityChangeRequest>;
  registerParentUser: (data: any) => Promise<{ user: any; linkedPlayerId?: string }>;
  fetchParentAuditLogs: (playerId?: string) => Promise<ParentAuditLog[]>;

  // Analytics Helpers
  getPlayerAttendanceStats: (playerId: string) => {
    totalSessions: number;
    attended: number;
    late: number;
    excused: number;
    sick: number;
    absent: number;
    percentage: number;
    totalMinutes: number;
  };

  getPlayerTrainingLoadStats: (playerId: string) => {
    totalLoad: number;
    averageLoad: number;
    completedSessionsCount: number;
    weeklyAverages: { weekLabel: string; weekStartIso: string; totalLoad: number; sessionsCount: number }[];
    recentLoads: {
      id: string;
      date: string;
      load: number;
      rpe: number | null;
      minutes: number;
      rpeSubmittedByRole?: 'coach' | 'parent';
      rpeSubmittedByName?: string;
      submittedAt?: string;
      recordedAt?: string;
      originalRpe?: number | null;
      revisedAt?: string;
      revisedByCoachName?: string;
      revisionReason?: string;
    }[];
  };

  // Recovery & Backup
  syncClientDataToServer: (clientData?: Partial<AcademyDatabase>) => Promise<any>;
  restoreAllData: () => Promise<any>;
  getRecoverySnapshotInfo: () => Promise<{
    hasSnapshot: boolean;
    playersCount: number;
    registrationsCount: number;
    usersCount: number;
    lastSaved: string | null;
    samplePlayerNames: string[];
  }>;
  restoreOfficial20Players: () => Promise<void>;
  deleteTestPlayers: () => Promise<{ count: number; remainingPlayers: number }>;
  restoreBackup: (backupData: any, mode?: 'replace' | 'merge') => Promise<any>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, firebaseUser, loginWithGoogle } = useAuth();
  const [database, setDatabase] = useState<AcademyDatabase>(createEmptyDatabase());
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [syncStatus, setSyncStatus] = useState<'connected' | 'syncing' | 'error' | 'offline'>('connected');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [subscriptionNonce, setSubscriptionNonce] = useState<number>(0);

  // Global filters
  const [selectedTeamId, setSelectedTeamId] = useState<string>('all');
  const [selectedDateRange, setSelectedDateRange] = useState<string>('all');
  const [selectedBirthYear, setSelectedBirthYear] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const unsubRef = useRef<(() => void) | null>(null);
  const prevCoachScopeRef = useRef<string>('');

  // Real-Time Multi-Device Firebase Firestore Subscription
  useEffect(() => {
    if (unsubRef.current) {
      unsubRef.current();
      unsubRef.current = null;
    }

    if (!currentUser || !auth.currentUser) {
      setDatabase(createEmptyDatabase());
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    setSyncStatus('syncing');

    const unsubscribe = subscribeToFirestoreDatabase(
      currentUser,
      (nextDb) => {
        setDatabase(nextDb);
        setIsLoading(false);
        setLastSyncedAt(new Date());
        setSyncStatus(navigator.onLine ? 'connected' : 'offline');
        setError(null);
      },
      (err) => {
        console.error('Firestore real-time sync error:', err);
        setIsLoading(false);
        setError(formatUserErrorMessage(err, 'Gagal menyinkronkan data dengan Firebase Firestore'));
        setSyncStatus('error');
      }
    );

    unsubRef.current = unsubscribe;

    const handleOnline = () => setSyncStatus('connected');
    const handleOffline = () => setSyncStatus('offline');
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      if (unsubRef.current) {
        unsubRef.current();
        unsubRef.current = null;
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [currentUser?.id, currentUser?.role, currentUser?.assignedTeamId, firebaseUser?.uid, subscriptionNonce]);

  const refreshData = async () => {
    setSyncStatus('syncing');
    setSubscriptionNonce((n) => n + 1);
  };

  const injectRegisteredPlayerAndUser = (
    playerOrPlayers: Player | Player[],
    user?: any,
    newRegistrations?: PlayerRegistration[]
  ) => {
    const newPlayers = (Array.isArray(playerOrPlayers) ? playerOrPlayers : [playerOrPlayers]).filter(
      Boolean
    );
    const regsToAdd = (Array.isArray(newRegistrations) ? newRegistrations : []).filter(Boolean);
    setDatabase((prev) => {
      const newIds = new Set(newPlayers.map((p) => p.id));
      const updatedPlayers =
        newPlayers.length > 0
          ? [...newPlayers, ...prev.players.filter((p) => !newIds.has(p.id))]
          : prev.players;
      const newRegIds = new Set(regsToAdd.map((r) => r.id));
      const updatedRegistrations =
        regsToAdd.length > 0
          ? [...regsToAdd, ...(prev.playerRegistrations || []).filter((r) => !newRegIds.has(r.id))]
          : prev.playerRegistrations;
      const updatedUsers = user
        ? [user, ...prev.users.filter((u) => u.id !== user.id)]
        : prev.users;
      return {
        ...prev,
        players: updatedPlayers,
        playerRegistrations: updatedRegistrations,
        users: updatedUsers,
      };
    });
  };

  const seedDemo = async () => {
    // Strictly disabled per zero-dummy-data rule
    throw new Error('Data dummy telah dinonaktifkan. Silakan gunakan data pemain nyata.');
  };

  const resetData = async () => {
    setIsSaving(true);
    setSyncStatus('syncing');
    setError(null);
    try {
      await firestoreDb.resetAcademyData();
      setSyncStatus('connected');
    } catch (err: any) {
      setError(formatUserErrorMessage(err, 'Gagal mengosongkan data di Firebase'));
      setSyncStatus('error');
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const syncClientDataToServer = async (customData?: Partial<AcademyDatabase>) => {
    setIsSaving(true);
    setSyncStatus('syncing');
    try {
      let dataToRestore = customData;
      if (!dataToRestore && typeof window !== 'undefined') {
        const cached = safeStorage.getItem('cfa_database_cache');
        if (cached) {
          dataToRestore = JSON.parse(cached);
        }
      }
      if (!dataToRestore) {
        return { success: false, restoredPlayersCount: 0 };
      }
      const res = await firestoreDb.restoreBackup(dataToRestore, 'merge');
      safeStorage.removeItem('cfa_database_cache');
      setSyncStatus('connected');
      return { success: true, ...res };
    } finally {
      setIsSaving(false);
    }
  };

  const restoreAllData = async () => {
    const res = await syncClientDataToServer();
    return res;
  };

  const getRecoverySnapshotInfo = async () => {
    try {
      const cached = safeStorage.getItem('cfa_database_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        const pList = Array.isArray(parsed?.players) ? parsed.players : [];
        return {
          hasSnapshot: pList.length > 0,
          playersCount: pList.length,
          registrationsCount: Array.isArray(parsed?.playerRegistrations) ? parsed.playerRegistrations.length : 0,
          usersCount: Array.isArray(parsed?.users) ? parsed.users.length : 0,
          lastSaved: parsed?.meta?.lastUpdated || null,
          samplePlayerNames: pList.slice(0, 5).map((p: any) => p.fullName).filter(Boolean),
        };
      }
    } catch {
      // ignore
    }
    return {
      hasSnapshot: false,
      playersCount: 0,
      registrationsCount: 0,
      usersCount: 0,
      lastSaved: null,
      samplePlayerNames: [],
    };
  };

  const restoreOfficial20Players = async () => {
    await restoreAllData();
  };

  const deleteTestPlayers = async () => {
    setIsSaving(true);
    setSyncStatus('syncing');
    try {
      const res = await firestoreDb.deleteTestPlayers(database.players);
      setSyncStatus('connected');
      return res;
    } finally {
      setIsSaving(false);
    }
  };

  const restoreBackup = async (backupData: any, mode: 'replace' | 'merge' = 'replace') => {
    setIsSaving(true);
    setSyncStatus('syncing');
    setError(null);
    try {
      const res = await firestoreDb.restoreBackup(backupData, mode);
      setSyncStatus('connected');
      return res;
    } catch (err: any) {
      setError(formatUserErrorMessage(err, 'Gagal memulihkan cadangan ke Firebase'));
      setSyncStatus('error');
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  // Wrapper helper for consistent loading & sync status feedback
  const withSave = async <T,>(fn: () => Promise<T>): Promise<T> => {
    setIsSaving(true);
    setSyncStatus('syncing');
    try {
      const result = await fn();
      setLastSyncedAt(new Date());
      setSyncStatus('connected');
      return result;
    } catch (err: any) {
      setSyncStatus('error');
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  // Players Mutators
  const createPlayer = (p: Partial<Player>) =>
    withSave(() => firestoreDb.createPlayer(p, database.players));

  const updatePlayer = (id: string, p: Partial<Player>) =>
    withSave(() => firestoreDb.updatePlayer(id, p));

  const archivePlayer = (id: string, archive: boolean) =>
    withSave(() => firestoreDb.updatePlayer(id, { status: archive ? 'archived' : 'active' }));

  const deletePlayer = (id: string) =>
    withSave(() => firestoreDb.deletePlayer(id));

  const importPlayersCsv = (playersList: Partial<Player>[]) =>
    withSave(() => firestoreDb.importPlayersCsv(playersList, database.players));

  // Sessions Mutators
  const upsertLocalSession = (saved: TrainingSession) => {
    setDatabase((prev) => {
      const existingList = prev.trainingSessions || [];
      const nextList = existingList.some((item) => item.id === saved.id)
        ? existingList.map((item) => (item.id === saved.id ? saved : item))
        : [saved, ...existingList];
      return {
        ...prev,
        trainingSessions: nextList,
      };
    });
  };

  const createSession = (s: Partial<TrainingSession>) =>
    withSave(async () => {
      const saved = await firestoreDb.saveSession(s);
      upsertLocalSession(saved);
      return saved;
    });

  const updateSession = (id: string, s: Partial<TrainingSession>) =>
    withSave(async () => {
      const saved = await firestoreDb.saveSession(s, id);
      upsertLocalSession(saved);
      return saved;
    });

  const deleteSession = (id: string) =>
    withSave(() => firestoreDb.deleteSession(id));

  // Attendance & Training Load Batches
  const saveAttendanceBatch = (
    sessionId: string,
    records: Array<{
      playerId: string;
      status: AttendanceRecord['status'];
      actualMinutes: number;
      notes?: string;
    }>
  ) => {
    const sess = database.trainingSessions.find((s) => s.id === sessionId) || null;
    const existingForSession = (database.attendanceRecords || []).filter(
      (a) => a && a.sessionId === sessionId
    );
    return withSave(() =>
      firestoreDb.batchSaveAttendance(
        sessionId,
        records,
        database.players,
        sess,
        existingForSession
      )
    );
  };

  const saveTrainingLoadBatch = (
    sessionId: string,
    records: Array<{
      playerId: string;
      actualDurationMinutes: number;
      rpe: number | null;
      playerResponseNotes?: string;
    }>
  ) => {
    const sess = database.trainingSessions.find((s) => s.id === sessionId);
    const sessionDate = sess?.date || getWibNowParts().dateIso;
    const existingForSession = (database.trainingLoadRecords || []).filter(
      (tl) => tl && tl.sessionId === sessionId
    );
    return withSave(() =>
      firestoreDb.batchSaveTrainingLoad(
        sessionId,
        sessionDate,
        records,
        database.players,
        currentUser?.name,
        existingForSession
      )
    );
  };

  const saveParentTrainingRpe = async (params: {
    sessionId: string;
    playerId: string;
    actualDurationMinutes: number;
    rpe: number;
    playerResponseNotes?: string;
  }): Promise<TrainingLoadRecord> => {
    const sess = (database.trainingSessions || []).find((s) => s.id === params.sessionId);
    if (!sess) {
      throw new Error('Jadwal sesi latihan tidak ditemukan.');
    }
    const eligibility = isSessionEligibleForParentRpe(sess);
    if (!eligibility.eligible) {
      throw new Error(eligibility.reason || 'RPE hanya dapat diisi setelah sesi latihan berlangsung.');
    }
    const player = (database.players || []).find((p) => p.id === params.playerId);
    if (!player) {
      throw new Error('Data atlet tidak ditemukan.');
    }
    const existingRecord = (database.trainingLoadRecords || []).find(
      (tl) => tl && tl.sessionId === params.sessionId && tl.playerId === params.playerId
    );
    if (existingRecord && existingRecord.rpe !== null && existingRecord.rpe !== undefined) {
      throw new Error(
        'RPE untuk sesi latihan ini sudah dikirim sebelumnya. Hubungi pelatih jika diperlukan koreksi.'
      );
    }
    return withSave(() =>
      firestoreDb.saveParentTrainingRpe({
        sessionId: sess.id,
        sessionDate: sess.date,
        player,
        parentName: currentUser?.name || currentUser?.email || 'Wali Murid',
        actualDurationMinutes: params.actualDurationMinutes,
        rpe: params.rpe,
        playerResponseNotes: params.playerResponseNotes,
        hasExistingRecord: Boolean(existingRecord),
      })
    );
  };

  const reviseTrainingLoadRecord = async (params: {
    recordId: string;
    newRpe: number;
    newDurationMinutes: number;
    playerResponseNotes?: string;
    reason?: string;
  }): Promise<TrainingLoadRecord> => {
    const existing = (database.trainingLoadRecords || []).find((tl) => tl && tl.id === params.recordId);
    if (!existing) {
      throw new Error('Catatan beban latihan tidak ditemukan.');
    }
    return withSave(() =>
      firestoreDb.reviseTrainingLoadRecord({
        existing,
        newRpe: params.newRpe,
        newDurationMinutes: params.newDurationMinutes,
        playerResponseNotes: params.playerResponseNotes,
        coachName: currentUser?.name || currentUser?.email || 'Pelatih',
        reason: params.reason,
      })
    );
  };

  // Evaluations
  const saveEvaluation = async (data: Partial<TechnicalTacticalEvaluation>, id?: string) => {
    await withSave(() => firestoreDb.saveEvaluation(data, database.players, id));
  };

  const togglePublishEvaluation = async (id: string, published: boolean) => {
    await withSave(() => firestoreDb.togglePublishEvaluation(id, published));
  };

  const deleteEvaluation = (id: string) =>
    withSave(() => firestoreDb.deleteEvaluation(id));

  // Motor Test Results
  const saveMotorTestResult = async (data: Partial<MotorTestResult>, id?: string) => {
    await withSave(() => firestoreDb.saveMotorTestResult(data, database.players, id));
  };

  const togglePublishMotorTestResult = async (id: string, published: boolean) => {
    await withSave(() => firestoreDb.togglePublishMotorTestResult(id, published));
  };

  const deleteMotorTestResult = (id: string) =>
    withSave(() => firestoreDb.deleteMotorTestResult(id));

  // LTAD Goals
  const saveLtadGoal = async (data: Partial<LtadGoal>, id?: string) => {
    await withSave(() => firestoreDb.saveLtadGoal(data, database.players, id));
  };

  const togglePublishLtadGoal = async (id: string, published: boolean) => {
    await withSave(() => firestoreDb.togglePublishLtadGoal(id, published));
  };

  const deleteLtadGoal = (id: string) =>
    withSave(() => firestoreDb.deleteLtadGoal(id));

  // Promotion Reviews
  const savePromotionReview = async (data: Partial<PromotionReview>, id?: string) => {
    await withSave(() => firestoreDb.savePromotionReview(data, id, database.players));
  };

  const deletePromotionReview = (id: string) =>
    withSave(() => firestoreDb.deletePromotionReview(id));

  // Matches & Academy Events
  const saveMatch = (data: Partial<MatchRecord>, id?: string) =>
    withSave(() => firestoreDb.saveMatch(data, id));
  const deleteMatch = (id: string) =>
    withSave(() => firestoreDb.deleteMatch(id));

  const saveAcademyEvent = (data: Partial<AcademyEvent>, id?: string) =>
    withSave(() => firestoreDb.saveAcademyEvent(data, id));
  const deleteAcademyEvent = (id: string) =>
    withSave(() => firestoreDb.deleteAcademyEvent(id));

  // Coach Attendance, Education & Directory
  const saveCoachAttendance = (data: Partial<CoachAttendanceRecord>, id?: string) =>
    withSave(() => firestoreDb.saveCoachAttendance(data, id));
  const deleteCoachAttendance = (id: string) =>
    withSave(() => firestoreDb.deleteCoachAttendance(id));

  const saveEducationProgress = (
    data: Partial<CoachEducationProgress> & { userId: string; moduleId: string; category: string }
  ) => withSave(() => firestoreDb.saveEducationProgress(data));

  const saveCoachProfile = (data: Partial<CoachProfile>, id?: string) =>
    withSave(() => firestoreDb.saveCoachProfile(data, id));
  const deleteCoachProfile = (id: string) =>
    withSave(() => firestoreDb.deleteCoachProfile(id));

  const saveCoachBoard = (data: Partial<CoachBoard>, id?: string) =>
    withSave(() => firestoreDb.saveCoachBoard(data, id));
  const deleteCoachBoard = (id: string) =>
    withSave(() => firestoreDb.deleteCoachBoard(id));

  const saveCoachLogbook = (data: Partial<CoachLogbook>, id?: string) =>
    withSave(() =>
      firestoreDb.saveCoachLogbook(data, id, {
        isAdmin: currentUser?.role === 'admin',
      })
    );
  const reviewCoachLogbook = (params: {
    id: string;
    status: 'Lengkap' | 'Perlu revisi';
    adminFeedback: string;
  }) =>
    withSave(() =>
      firestoreDb.reviewCoachLogbook({
        ...params,
        reviewerUid: currentUser?.id || auth.currentUser?.uid || 'admin',
        reviewerName: currentUser?.name || auth.currentUser?.displayName || 'Administrator CFA',
      })
    );
  const deleteCoachLogbook = (id: string) =>
    withSave(() => firestoreDb.deleteCoachLogbook(id));

  // Teams & Motor Tests Protocols
  const createTeam = (t: Partial<Team>) => withSave(() => firestoreDb.saveTeam(t));
  const updateTeam = (id: string, t: Partial<Team>) => withSave(() => firestoreDb.saveTeam(t, id));
  const deleteTeam = (id: string) => withSave(() => firestoreDb.deleteTeam(id));

  const createMotorTest = (t: Partial<MotorTest>) => withSave(() => firestoreDb.saveMotorTest(t));
  const updateMotorTest = (id: string, t: Partial<MotorTest>) =>
    withSave(() => firestoreDb.saveMotorTest(t, id));
  const deleteMotorTest = (id: string) => withSave(() => firestoreDb.deleteMotorTest(id));

  // Self-Service Registrations
  const createRegistration = (data: Partial<PlayerRegistration>) =>
    withSave(() => firestoreDb.createRegistration(data));

  const updateRegistration = (id: string, updates: Partial<PlayerRegistration>) =>
    withSave(() => firestoreDb.updateRegistration(id, updates));

  const approveRegistration = (
    id: string,
    options: { teamId: string; adminNotes?: string; reviewerName: string; overrideDuplicate?: boolean }
  ) => withSave(() => firestoreDb.approveRegistration(id, options, database.players));

  const rejectRegistration = (id: string, options: { reason: string; reviewerName: string }) =>
    withSave(() =>
      firestoreDb.updateRegistration(id, {
        status: 'rejected',
        adminNotes: options.reason,
        reviewerName: options.reviewerName,
        reviewedAt: new Date().toISOString(),
      })
    );

  const requestRevisionRegistration = (
    id: string,
    options: { notes: string; reviewerName: string }
  ) =>
    withSave(() =>
      firestoreDb.updateRegistration(id, {
        status: 'needs_revision',
        adminNotes: options.notes,
        reviewerName: options.reviewerName,
        reviewedAt: new Date().toISOString(),
      })
    );

  const deleteRegistration = (id: string) =>
    withSave(() => firestoreDb.deleteRegistration(id));

  const checkDuplicatePlayer = async (fullName: string, birthDate: string) => {
    const cleanName = (fullName || '').trim().toLowerCase();
    const matched = (database.players || []).find(
      (p) =>
        p.fullName?.trim().toLowerCase() === cleanName &&
        (!birthDate || p.birthDate === birthDate)
    );
    if (matched) {
      return {
        isDuplicate: true,
        matchedPlayer: matched,
        message: `Atlet atas nama "${matched.fullName}" sudah terdaftar (${matched.id}).`,
      };
    }
    return { isDuplicate: false };
  };

  // Parent Portal Mutators
  const createParentInviteCode = (playerId: string, createdBy?: string, relationship?: string) => {
    const player = database.players.find((p) => p.id === playerId) || {
      id: playerId,
      fullName: playerId,
    } as Player;
    return withSave(() => firestoreDb.createParentInviteCode(player, createdBy, relationship));
  };

  const submitParentLinkRequest = (data: any) =>
    withSave(() => firestoreDb.createParentLinkRequest(data));

  const approveParentLinkRequest = (id: string, adminName?: string) =>
    withSave(() => firestoreDb.approveParentLinkRequest(id, adminName));

  const rejectParentLinkRequest = (id: string, reason: string, adminName?: string) =>
    withSave(() => firestoreDb.rejectParentLinkRequest(id, reason, adminName));

  const linkParentDirect = (parentId: string, playerId: string, adminName?: string) =>
    withSave(() => firestoreDb.linkParentDirect(parentId, playerId, adminName));

  const unlinkParentDirect = (parentId: string, playerId: string, _adminName?: string) =>
    withSave(() => firestoreDb.unlinkParentDirect(parentId, playerId));

  const parentUpdateChildBasicInfo = (parentId: string, playerId: string, updates: any) =>
    withSave(() => firestoreDb.parentUpdateChildBasicInfo(parentId, playerId, updates));

  const createChildIdentityChangeRequest = (data: any) =>
    withSave(() => firestoreDb.createChildIdentityChangeRequest(data));

  const approveChildIdentityChangeRequest = (id: string, adminName?: string) =>
    withSave(() => firestoreDb.approveChildIdentityChangeRequest(id, adminName));

  const rejectChildIdentityChangeRequest = (id: string, adminNotes: string, adminName?: string) =>
    withSave(() => firestoreDb.rejectChildIdentityChangeRequest(id, adminNotes, adminName));

  const registerParentUser = async (data: any) => {
    const user = await loginWithGoogle({
      preferredRole: 'parent',
      name: data.name,
      phone: data.phone,
      relationship: data.relationship,
    });
    if (data.inviteCode) {
      const req = await submitParentLinkRequest({
        parentId: user.id,
        parentName: user.name,
        parentEmail: user.email,
        parentPhone: user.phone,
        relationship: user.relationship || 'Wali',
        inviteCodeUsed: data.inviteCode,
      });
      return { user, linkedPlayerId: req.playerId };
    }
    return { user };
  };

  const fetchParentAuditLogs = async (playerId?: string) => {
    const logs = database.parentAuditLogs || [];
    return playerId ? logs.filter((l) => l.playerId === playerId) : logs;
  };

  // Filtered views with defensive Coach Category / Legacy Team Isolation
  const coachScope = useMemo(() => resolveCoachScope(currentUser), [currentUser]);
  const coachTeamScope = coachScope.legacyTeamId || '';
  const coachCategoryScope = coachScope.category;

  useEffect(() => {
    if (coachScope.legacyTeamId) {
      setSelectedTeamId(coachScope.legacyTeamId);
    } else if (coachScope.categoryId || prevCoachScopeRef.current) {
      setSelectedTeamId('all');
    }
    prevCoachScopeRef.current = coachScope.legacyTeamId || coachScope.categoryId || '';
  }, [coachScope.legacyTeamId, coachScope.categoryId]);

  const players = useMemo(() => {
    const all = database?.players || [];
    if (coachCategoryScope) {
      return all.filter((p) => p && getExplicitPlayerCategory(p) === coachCategoryScope);
    }
    if (!coachTeamScope) return all;
    return all.filter((p) => p && p.teamId === coachTeamScope);
  }, [database?.players, coachCategoryScope, coachTeamScope]);

  const scopedPlayerIds = useMemo(
    () => new Set(players.map((p) => p.id)),
    [players]
  );

  const activePlayers = useMemo(() => players.filter((p) => p && p.status === 'active'), [players]);
  const archivedPlayers = useMemo(() => players.filter((p) => p && p.status === 'archived'), [players]);
  const teams = useMemo(() => database?.teams || [], [database?.teams]);
  const sessions = useMemo(() => {
    const all = database?.trainingSessions || [];
    if (coachCategoryScope) {
      return all.filter((s) => {
        if (!s) return false;
        const resolved = resolveSessionCategory(s);
        return resolved?.category === 'ALL' || resolved?.category === coachCategoryScope;
      });
    }
    if (!coachTeamScope) return all;
    return all.filter((s) => s && (s.teamId === 'all' || s.teamId === coachTeamScope));
  }, [database?.trainingSessions, coachCategoryScope, coachTeamScope]);

  const isCoachDataScoped = Boolean(coachTeamScope || coachCategoryScope);
  const coachScopeKey = coachScope.categoryId || coachTeamScope;

  const attendanceRecords = useMemo(() => {
    const all = database?.attendanceRecords || [];
    if (!isCoachDataScoped) return all;
    return all.filter((r) => r && scopedPlayerIds.has(r.playerId));
  }, [database?.attendanceRecords, isCoachDataScoped, scopedPlayerIds]);

  const trainingLoads = useMemo(() => {
    const all = database?.trainingLoadRecords || [];
    if (!isCoachDataScoped) return all;
    return all.filter((r) => r && scopedPlayerIds.has(r.playerId));
  }, [database?.trainingLoadRecords, isCoachDataScoped, scopedPlayerIds]);

  const evaluations = useMemo(() => {
    const all = database?.evaluations || [];
    if (!isCoachDataScoped) return all;
    return all.filter((e) => e && scopedPlayerIds.has(e.playerId));
  }, [database?.evaluations, isCoachDataScoped, scopedPlayerIds]);

  const motorTests = useMemo(() => database?.motorTests || [], [database?.motorTests]);
  const motorTestResults = useMemo(() => {
    const all = database?.motorTestResults || [];
    if (!isCoachDataScoped) return all;
    return all.filter((m) => m && scopedPlayerIds.has(m.playerId));
  }, [database?.motorTestResults, isCoachDataScoped, scopedPlayerIds]);

  const ltadGoals = useMemo(() => {
    const all = database?.ltadGoals || [];
    if (!isCoachDataScoped) return all;
    return all.filter((g) => g && scopedPlayerIds.has(g.playerId));
  }, [database?.ltadGoals, isCoachDataScoped, scopedPlayerIds]);

  const promotionReviews = useMemo(() => {
    const all = database?.promotionReviews || [];
    if (!isCoachDataScoped) return all;
    return all.filter((r) => r && scopedPlayerIds.has(r.playerId));
  }, [database?.promotionReviews, isCoachDataScoped, scopedPlayerIds]);

  const matches = useMemo(() => {
    const all = database?.matches || [];
    if (!coachScopeKey) return all;
    return all.filter((m) => m && (m.teamId === 'all' || m.teamId === coachScopeKey));
  }, [database?.matches, coachScopeKey]);

  const coachAttendances = useMemo(() => {
    return database?.coachAttendances || [];
  }, [database?.coachAttendances]);

  const coachEducationProgress = useMemo(() => {
    return database?.coachEducationProgress || [];
  }, [database?.coachEducationProgress]);

  const academyEvents = useMemo(() => {
    const all = database?.academyEvents || [];
    if (!coachScopeKey) return all;
    return all.filter((e) => e && (e.teamId === 'all' || e.teamId === coachScopeKey));
  }, [database?.academyEvents, coachScopeKey]);

  const coachProfiles = useMemo(() => {
    return database?.coachProfiles || [];
  }, [database?.coachProfiles]);

  const coachBoards = useMemo(() => {
    const all = database?.coachBoards || [];
    if (!coachScopeKey) return all;
    return all.filter((b) => b && (b.teamId === 'all' || b.teamId === coachScopeKey));
  }, [database?.coachBoards, coachScopeKey]);

  const coachLogbooks = useMemo(() => {
    const all = database?.coachLogbooks || [];
    if (currentUser?.role === 'admin') return all;
    if (currentUser?.role === 'parent') return [];
    const uid = currentUser?.id || auth.currentUser?.uid || '';
    return all.filter((lb) => lb && (!uid || lb.coachId === uid));
  }, [database?.coachLogbooks, currentUser?.role, currentUser?.id]);

  const registrations = useMemo(
    () => database.playerRegistrations || [],
    [database.playerRegistrations]
  );
  const pendingRegistrationsCount = useMemo(
    () => (registrations || []).filter((r) => r && r.status === 'pending').length,
    [registrations]
  );

  // Parent Portal Entities
  const parentInviteCodes = useMemo(
    () => database.parentInviteCodes || [],
    [database.parentInviteCodes]
  );
  const parentLinkRequests = useMemo(
    () => database.parentLinkRequests || [],
    [database.parentLinkRequests]
  );
  const parentAuditLogs = useMemo(
    () => database.parentAuditLogs || [],
    [database.parentAuditLogs]
  );
  const childIdentityChangeRequests = useMemo(
    () => database.childIdentityChangeRequests || [],
    [database.childIdentityChangeRequests]
  );
  const pendingLinkRequestsCount = useMemo(
    () => (parentLinkRequests || []).filter((r) => r && r.status === 'pending').length,
    [parentLinkRequests]
  );
  const pendingIdentityRequestsCount = useMemo(
    () => (childIdentityChangeRequests || []).filter((r) => r && r.status === 'pending').length,
    [childIdentityChangeRequests]
  );

  // Analytics Helpers
  const getPlayerAttendanceStats = (playerId: string) => {
    const player = players.find((p) => p && p.id === playerId);
    if (!player) {
      return { totalSessions: 0, attended: 0, late: 0, excused: 0, sick: 0, absent: 0, percentage: 0, totalMinutes: 0 };
    }

    const completedSessionIds = new Set(
      (sessions || [])
        .filter((s) => s && s.teamId === player.teamId && s.status === 'completed')
        .map((s) => s.id)
    );

    const playerAtts = (attendanceRecords || []).filter(
      (a) => a && a.playerId === playerId && completedSessionIds.has(a.sessionId)
    );

    let attended = 0;
    let late = 0;
    let excused = 0;
    let sick = 0;
    let absent = 0;
    let totalMinutes = 0;

    playerAtts.forEach((a) => {
      totalMinutes += a.actualMinutes || 0;
      if (a.status === 'present') attended++;
      else if (a.status === 'late') late++;
      else if (a.status === 'excused') excused++;
      else if (a.status === 'sick') sick++;
      else if (a.status === 'absent') absent++;
    });

    const totalHeld = completedSessionIds.size;
    const participationCount = attended + late;
    const percentage = totalHeld > 0 ? Math.round((participationCount / totalHeld) * 100) : 0;

    return {
      totalSessions: totalHeld,
      attended,
      late,
      excused,
      sick,
      absent,
      percentage,
      totalMinutes,
    };
  };

  const getPlayerTrainingLoadStats = (playerId: string) => {
    const loads = (trainingLoads || []).filter((tl) => tl && tl.playerId === playerId);
    let totalLoad = 0;
    let validSessionsCount = 0;

    const recentLoads: {
      id: string;
      date: string;
      load: number;
      rpe: number | null;
      minutes: number;
      rpeSubmittedByRole?: 'coach' | 'parent';
      rpeSubmittedByName?: string;
      submittedAt?: string;
      recordedAt?: string;
      originalRpe?: number | null;
      revisedAt?: string;
      revisedByCoachName?: string;
      revisionReason?: string;
    }[] = [];
    const sorted = [...loads].sort((a, b) => (a.sessionDate || '').localeCompare(b.sessionDate || ''));

    sorted.forEach((tl) => {
      if (
        tl &&
        tl.rpe !== null &&
        tl.rpe !== undefined &&
        tl.rpe >= 0 &&
        tl.trainingLoad !== null &&
        tl.trainingLoad !== undefined &&
        tl.trainingLoad >= 0
      ) {
        totalLoad += tl.trainingLoad;
        validSessionsCount++;
        recentLoads.push({
          id: tl.id,
          date: tl.sessionDate || '',
          load: tl.trainingLoad,
          rpe: tl.rpe,
          minutes: tl.actualDurationMinutes || 0,
          rpeSubmittedByRole: tl.rpeSubmittedByRole,
          rpeSubmittedByName: tl.rpeSubmittedByName,
          submittedAt: tl.submittedAt,
          recordedAt: tl.recordedAt,
          originalRpe: tl.originalRpe,
          revisedAt: tl.revisedAt,
          revisedByCoachName: tl.revisedByCoachName,
          revisionReason: tl.revisionReason,
        });
      }
    });

    const averageLoad = validSessionsCount > 0 ? Math.round(totalLoad / validSessionsCount) : 0;

    const weeklyMap = new Map<string, { totalLoad: number; sessionsCount: number }>();
    recentLoads.forEach((item) => {
      if (!item.date) return;
      const weekStart = getWeekStartIso(item.date);
      const prev = weeklyMap.get(weekStart) || { totalLoad: 0, sessionsCount: 0 };
      weeklyMap.set(weekStart, {
        totalLoad: prev.totalLoad + item.load,
        sessionsCount: prev.sessionsCount + 1,
      });
    });

    const weeklyAverages = Array.from(weeklyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([weekStartIso, val]) => ({
        weekStartIso,
        weekLabel: formatWeekLabelId(weekStartIso),
        totalLoad: val.totalLoad,
        sessionsCount: val.sessionsCount,
      }));

    return {
      totalLoad,
      averageLoad,
      completedSessionsCount: validSessionsCount,
      weeklyAverages,
      recentLoads,
    };
  };

  useEffect(() => {
    setActiveFirestoreSaveState(isSaving);
    return () => setActiveFirestoreSaveState(false);
  }, [isSaving]);

  return (
    <DataContext.Provider
      value={{
        database,
        isLoading,
        error,
        syncStatus,
        lastSyncedAt,
        isSaving,
        refreshData,
        seedDemo,
        resetData,
        selectedTeamId,
        setSelectedTeamId,
        selectedDateRange,
        setSelectedDateRange,
        selectedBirthYear,
        setSelectedBirthYear,
        searchQuery,
        setSearchQuery,
        players,
        activePlayers,
        archivedPlayers,
        teams,
        sessions,
        attendanceRecords,
        trainingLoads,
        evaluations,
        motorTests,
        motorTestResults,
        ltadGoals,
        promotionReviews,
        matches,
        coachAttendances,
        coachEducationProgress,
        academyEvents,
        coachProfiles,
        coachBoards,
        coachLogbooks,
        createPlayer,
        updatePlayer,
        archivePlayer,
        deletePlayer,
        importPlayersCsv,
        createSession,
        updateSession,
        deleteSession,
        saveAttendanceBatch,
        saveTrainingLoadBatch,
        saveParentTrainingRpe,
        reviseTrainingLoadRecord,
        saveEvaluation,
        togglePublishEvaluation,
        deleteEvaluation,
        saveMotorTestResult,
        togglePublishMotorTestResult,
        deleteMotorTestResult,
        saveLtadGoal,
        togglePublishLtadGoal,
        deleteLtadGoal,
        savePromotionReview,
        deletePromotionReview,
        saveMatch,
        deleteMatch,
        saveAcademyEvent,
        deleteAcademyEvent,
        saveCoachAttendance,
        deleteCoachAttendance,
        saveEducationProgress,
        saveCoachProfile,
        deleteCoachProfile,
        saveCoachBoard,
        deleteCoachBoard,
        saveCoachLogbook,
        reviewCoachLogbook,
        deleteCoachLogbook,
        registrations,
        pendingRegistrationsCount,
        createRegistration,
        updateRegistration,
        approveRegistration,
        rejectRegistration,
        requestRevisionRegistration,
        deleteRegistration,
        checkDuplicatePlayer,
        createTeam,
        updateTeam,
        deleteTeam,
        createMotorTest,
        updateMotorTest,
        deleteMotorTest,
        getPlayerAttendanceStats,
        getPlayerTrainingLoadStats,
        parentInviteCodes,
        parentLinkRequests,
        parentAuditLogs,
        childIdentityChangeRequests,
        pendingLinkRequestsCount,
        pendingIdentityRequestsCount,
        createParentInviteCode,
        submitParentLinkRequest,
        approveParentLinkRequest,
        rejectParentLinkRequest,
        linkParentDirect,
        unlinkParentDirect,
        parentUpdateChildBasicInfo,
        createChildIdentityChangeRequest,
        approveChildIdentityChangeRequest,
        rejectChildIdentityChangeRequest,
        registerParentUser,
        fetchParentAuditLogs,
        injectRegisteredPlayerAndUser,
        syncClientDataToServer,
        restoreAllData,
        getRecoverySnapshotInfo,
        restoreOfficial20Players,
        deleteTestPlayers,
        restoreBackup,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export function useData() {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
}
