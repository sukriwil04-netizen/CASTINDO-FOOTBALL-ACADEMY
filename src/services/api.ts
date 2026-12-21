import {
  AcademyDatabase,
  AttendanceRecord,
  LtadGoal,
  MotorTestResult,
  Player,
  PromotionReview,
  TechnicalTacticalEvaluation,
  TrainingLoadRecord,
  TrainingSession,
  User,
  Team,
  MotorTest,
  PlayerRegistration,
  ParentInviteCode,
  ParentLinkRequest,
  ParentAuditLog,
  ChildIdentityChangeRequest,
} from '../types/database.ts';
import { AiSportsScientistResult } from '../types/sportsScience.ts';
import { safeStorage } from '../utils/safeStorage.ts';
import { auth } from '../lib/firebase.ts';
import type { AppVersionResponse, DeployedBuildInfo } from '../config/appVersion.ts';

export const LOCAL_STORAGE_KEY = 'cfa_database_cache';

export function clearDatabaseCache(): void {
  safeStorage.removeItem(LOCAL_STORAGE_KEY);
  safeStorage.removeItem('cfa_player_registrations');
  safeStorage.removeItem('cfa_player_registration_draft');
}

export function safeSetDatabaseCache(data: any, forceClear = false): void {
  try {
    safeStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Unable to persist database to cache (quota or disabled):', err);
  }
}

export const AUTH_TOKEN_KEY = 'cfa_auth_token_v1';
export const AUTH_USER_KEY = 'cfa_current_user_id';
export const AUTH_USER_OBJECT_KEY = 'cfa_current_user_object';

function isValidJwtFormat(token: string | null): token is string {
  if (!token || typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (trimmed.startsWith('firebase_') || trimmed.startsWith('cfa_tok_')) {
    return false;
  }
  const parts = trimmed.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0 && /^[A-Za-z0-9_-]+$/.test(p));
}

export async function getAuthHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (typeof window === 'undefined') {
    return headers;
  }

  let token: string | null = null;

  if (auth.currentUser) {
    try {
      token = await auth.currentUser.getIdToken(forceRefresh);
      if (token) {
        safeStorage.setItem(AUTH_TOKEN_KEY, token);
      }
    } catch (err) {
      console.warn('Gagal mengambil Firebase ID Token:', err);
    }
  } else if (!forceRefresh) {
    const cached = safeStorage.getItem(AUTH_TOKEN_KEY);
    if (isValidJwtFormat(cached)) {
      token = cached.trim();
    }
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token.trim()}`;
  }

  return headers;
}

function isStartingServerHtml(contentType: string, textSnippet: string): boolean {
  if (!contentType.toLowerCase().includes('text/html')) return false;
  return /Starting Server\.\.\.|<title>\s*Starting Server/i.test(textSnippet);
}

function isTransientProxyGateway(
  status: number,
  contentType: string,
  textSnippet: string
): boolean {
  if (isStartingServerHtml(contentType, textSnippet)) return true;
  if (status === 502 || status === 503 || status === 504) {
    return (
      contentType.toLowerCase().includes('text/html') ||
      /502 Bad Gateway|503 Service (?:Temporarily )?Unavailable|504 Gateway Time-?out/i.test(
        textSnippet
      )
    );
  }
  return false;
}

async function fetchWithColdStartRetry(
  input: RequestInfo | URL,
  init: RequestInit = {},
  maxRetries = 4
): Promise<Response> {
  const retryDelaysMs = [700, 1400, 2200, 3000];
  let attempt = 0;

  while (true) {
    const res = await fetch(input, init);
    const contentType = res.headers?.get('content-type') || '';
    const isHtml = contentType.toLowerCase().includes('text/html');
    const isTransientProxyStatus = res.status === 502 || res.status === 503 || res.status === 504;

    if (attempt < maxRetries && (isHtml || isTransientProxyStatus)) {
      let shouldRetry = isTransientProxyStatus;
      if (!shouldRetry && isHtml && typeof res.clone === 'function') {
        const clonedText = await res
          .clone()
          .text()
          .catch(() => '');
        shouldRetry = isStartingServerHtml(contentType, clonedText);
      }

      if (shouldRetry) {
        const delay = retryDelaysMs[Math.min(attempt, retryDelaysMs.length - 1)];
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
    }

    return res;
  }
}

export async function authenticatedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const baseHeaders = await getAuthHeaders(false);
  const customHeaders = (init.headers as Record<string, string> | undefined) || {};
  const method = (init.method || 'GET').toUpperCase();
  const useRetry = method === 'GET' || method === 'HEAD';

  const doFetch = (headers: Record<string, string>) =>
    useRetry
      ? fetchWithColdStartRetry(input, { ...init, headers })
      : fetch(input, { ...init, headers });

  let res = await doFetch({
    ...customHeaders,
    ...baseHeaders,
  });

  if (res.status === 401 && auth.currentUser) {
    const refreshedHeaders = await getAuthHeaders(true);
    res = await doFetch({
      ...customHeaders,
      ...refreshedHeaders,
    });
  }

  return res;
}

export async function parseApiResponse<T = any>(
  res: Response,
  defaultErrorMsg = 'Terjadi kesalahan pada komunikasi server'
): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.toLowerCase().includes('application/json');

  if (!res.ok) {
    if (isJson) {
      const err = await res.json().catch(() => ({}));
      const message = err.error || err.message || `${defaultErrorMsg} (Kode: ${res.status})`;
      const errorObj = new Error(message);
      (errorObj as any).status = res.status;
      (errorObj as any).code = err.code || (res.status === 401 ? 'UNAUTHORIZED' : undefined);
      throw errorObj;
    }
    const textSnippet = await res.text().catch(() => '');
    if (isTransientProxyGateway(res.status, contentType, textSnippet)) {
      console.warn(
        `[API Cold Start] Backend server temporarily unavailable (HTTP ${res.status}).`
      );
      const transientError = new Error(
        'Server aplikasi sedang bersiap atau memuat ulang. Silakan tunggu beberapa detik.'
      );
      (transientError as any).status = res.status;
      (transientError as any).isTransient = true;
      throw transientError;
    }
    console.error(`[API HTTP ${res.status}] Expected JSON, received ${contentType}:`, textSnippet.slice(0, 200));
    throw new Error(
      `Layanan backend mengembalikan status ${res.status} (${res.statusText || 'Error non-JSON'}). Silakan coba sesaat lagi.`
    );
  }

  if (!isJson) {
    const textSnippet = await res.text().catch(() => '');
    if (isStartingServerHtml(contentType, textSnippet)) {
      console.warn('[API Cold Start] Received server boot interstitial page; retrying or falling back.');
      throw new Error('Server aplikasi sedang bersiap. Silakan tunggu beberapa detik.');
    }
    console.warn(`[API Non-JSON Response] Content-Type: ${contentType}`, textSnippet.slice(0, 200));
    throw new Error(
      'Server tidak mengembalikan respons data JSON yang valid. Pastikan rute API backend terhubung.'
    );
  }

  try {
    return (await res.json()) as T;
  } catch (err: any) {
    throw new Error(`Gagal memproses data JSON dari server: ${err.message}`);
  }
}

export const api = {
  // --- Public & Auth Methods ---
  async getAppVersion(): Promise<AppVersionResponse> {
    const res = await fetchWithColdStartRetry(`/api/app-version?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
      },
    });
    return parseApiResponse<AppVersionResponse>(res, 'Gagal memeriksa versi aplikasi terbaru.');
  },

  async getDeployedBuildInfo(): Promise<DeployedBuildInfo> {
    const res = await fetchWithColdStartRetry(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache',
      },
    });
    return parseApiResponse<DeployedBuildInfo>(res, 'Gagal memeriksa versi build hosting.');
  },

  async getAndroidUpdateManifest() {
    const res = await fetchWithColdStartRetry(`/api/app-version/android-manifest?t=${Date.now()}`, {
      cache: 'no-store',
    });
    return parseApiResponse(res, 'Gagal memuat manifes pembaruan Android.');
  },

  async publishAppVersion(payload: {
    version: string;
    releaseDate?: string;
    changelog: string[];
    mandatory?: boolean;
    minimumSupportedVersion?: string;
    androidApk?: {
      appId?: string;
      latestVersionName?: string;
      latestVersionCode?: number;
      minSupportedVersionCode?: number;
      apkUrl?: string;
      distributionChannel?: 'google_play' | 'signed_apk' | 'pwa_twa';
      sha256?: string;
      expectedSignerSha256?: string;
      fileSizeBytes?: number;
      releaseNotes?: string;
    };
    iosNative?: {
      latestVersion?: string;
      appStoreUrl?: string;
      distributionChannel?: 'app_store' | 'pwa_safari';
      releaseNotes?: string;
    };
  }) {
    const res = await authenticatedFetch('/api/app-version', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return parseApiResponse<{ success: boolean; manifest: any }>(
      res,
      'Gagal menerbitkan versi aplikasi terbaru.'
    );
  },

  async getPublicAcademyInfo() {
    const res = await fetchWithColdStartRetry('/api/public/academy-info');
    return parseApiResponse(res, 'Gagal memuat informasi akademi.');
  },

  async getAdminSetupStatus(): Promise<{ isConfigured: boolean }> {
    try {
      const res = await fetchWithColdStartRetry('/api/auth/admin-setup-status');
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.toLowerCase().includes('application/json')) {
        return { isConfigured: true };
      }
      return await res.json();
    } catch {
      return { isConfigured: true };
    }
  },

  async getMe(): Promise<{ user: User }> {
    const res = await authenticatedFetch('/api/auth/me');
    return parseApiResponse<{ user: User }>(res, 'Gagal memverifikasi status autentikasi');
  },

  async setupInitialAdmin(data: {
    name: string;
    email: string;
    password?: string;
    setupKey: string;
  }): Promise<{ user: User; token: string }> {
    const res = await authenticatedFetch('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return parseApiResponse<{ user: User; token: string }>(
      res,
      'Gagal mengatur akun administrator pertama.'
    );
  },

  async recoverOfficialAdmin(): Promise<{ success: boolean; message: string; user: User }> {
    const res = await authenticatedFetch('/api/auth/recover-admin', {
      method: 'POST',
    });
    return parseApiResponse<{ success: boolean; message: string; user: User }>(
      res,
      'Gagal memulihkan akun administrator resmi'
    );
  },

  async login(email: string, password?: string): Promise<{ user: User; token: string }> {
    const cleanEmail = (email || '').trim().toLowerCase();
    const res = await authenticatedFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail, password }),
    });
    return parseApiResponse<{ user: User; token: string }>(
      res,
      'Autentikasi menggunakan Firebase Authentication (Google Sign-In).'
    );
  },

  async registerParentAccount(data: {
    name: string;
    email: string;
    password?: string;
    phone?: string;
    relationship?: string;
    inviteCode?: string;
    avatarUrl?: string;
  }): Promise<{ user: User; token: string; linkedPlayerId?: string }> {
    const res = await authenticatedFetch('/api/auth/register-parent', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return parseApiResponse<{ user: User; token: string; linkedPlayerId?: string }>(
      res,
      'Gagal mendaftar akun orang tua/wali.'
    );
  },

  async registerCoach(data: {
    name: string;
    email: string;
    password: string;
    role?: 'head_coach' | 'assistant_coach';
    assignedTeamId?: string;
    phone?: string;
    avatarUrl?: string;
  }): Promise<{ user: User; token: string }> {
    const res = await authenticatedFetch('/api/auth/register-coach', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return parseApiResponse<{ user: User; token: string }>(
      res,
      'Gagal mendaftarkan akun pelatih.'
    );
  },

  async registerParentWithAthlete(data: {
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
      primaryPosition: string;
      secondaryPosition?: string;
      dominantFoot?: any;
      playingExperience?: string;
      previousClub?: string;
      additionalNotes?: string;
    }>;
  }): Promise<{
    user: User;
    player: Player;
    players?: Player[];
    registration: PlayerRegistration;
    registrations?: PlayerRegistration[];
    token: string;
  }> {
    const res = await authenticatedFetch('/api/auth/register-parent-athlete', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return parseApiResponse<{
      user: User;
      player: Player;
      players?: Player[];
      registration: PlayerRegistration;
      registrations?: PlayerRegistration[];
      token: string;
    }>(res, 'Gagal mendaftarkan akun wali murid dan data atlet.');
  },

  async addAthleteForParent(data: {
    fullName: string;
    nickname: string;
    birthDate: string;
    birthPlace?: string;
    gender?: 'Laki-laki' | 'Perempuan';
    photoUrl?: string;
    address?: string;
    school?: string;
    schoolGrade?: string;
    primaryPosition: string;
    secondaryPosition?: string;
    dominantFoot?: any;
    playingExperience?: string;
    previousClub?: string;
    additionalNotes?: string;
  }): Promise<{ player: Player; user: User }> {
    const res = await authenticatedFetch('/api/parent/add-athlete', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return parseApiResponse<{ player: Player; user: User }>(res, 'Gagal menambahkan atlet baru.');
  },

  async approveParentAccount(userId: string): Promise<User> {
    const res = await authenticatedFetch(`/api/users/${encodeURIComponent(userId)}/approve-parent`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal menyetujui akun orang tua.');
    }
    const data = await res.json();
    return data.user;
  },

  async rejectParentAccount(userId: string, reason: string): Promise<User> {
    const res = await authenticatedFetch(`/api/users/${encodeURIComponent(userId)}/reject-parent`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal menolak akun orang tua.');
    }
    const data = await res.json();
    return data.user;
  },

  async getDatabaseVersion(): Promise<{ version: number; lastUpdated: string }> {
    const res = await authenticatedFetch('/api/database/version');
    return parseApiResponse<{ version: number; lastUpdated: string }>(
      res,
      'Gagal memeriksa status versi database server'
    );
  },

  subscribeDatabaseEvents(_onEvent: (event: any) => void, _onError?: (err: any) => void): () => void {
    // Real-time synchronization is handled directly via authenticated Firebase Firestore onSnapshot listeners.
    return () => {};
  },

  async getDatabase(): Promise<AcademyDatabase> {
    const res = await authenticatedFetch('/api/database', {
      headers: await getAuthHeaders(),
    });
    const data = await parseApiResponse<AcademyDatabase>(
      res,
      'Gagal memuat basis data akademi dari database server.'
    );
    safeSetDatabaseCache(data);
    return data;
  },

  async syncClientDataToServer(clientData: Partial<AcademyDatabase>): Promise<{
    success: boolean;
    restoredPlayersCount: number;
    restoredRegistrationsCount: number;
    restoredUsersCount: number;
    database: AcademyDatabase;
  }> {
    const res = await authenticatedFetch('/api/database/sync-from-client', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(clientData),
    });
    if (!res.ok) throw new Error('Gagal menyinkronkan data cache lokal ke server.');
    const result = await res.json();
    if (result.database) {
      safeSetDatabaseCache(result.database);
    }
    return result;
  },

  async getDatabaseHealthStats(): Promise<{
    playersCount: number;
    registrationsCount: number;
    usersCount: number;
    lastUpdated: string | null;
  }> {
    const res = await authenticatedFetch('/api/database/health-stats', {
      headers: await getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Gagal memeriksa status basis data.');
    return res.json();
  },

  async seedDemo(): Promise<AcademyDatabase> {
    const res = await authenticatedFetch('/api/seed-demo', {
      method: 'POST',
      headers: await getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Gagal memuat data demo.');
    const result = await res.json();
    safeSetDatabaseCache(result.database);
    return result.database;
  },

  async getRecoverySnapshotInfo(): Promise<{
    hasSnapshot: boolean;
    playersCount: number;
    registrationsCount: number;
    usersCount: number;
    lastSaved: string | null;
    samplePlayerNames: string[];
  }> {
    try {
      const res = await authenticatedFetch('/api/database/recovery-snapshot-info', {
        headers: await getAuthHeaders(),
      });
      if (!res.ok) {
        return {
          hasSnapshot: false,
          playersCount: 0,
          registrationsCount: 0,
          usersCount: 0,
          lastSaved: null,
          samplePlayerNames: [],
        };
      }
      return await res.json();
    } catch {
      return {
        hasSnapshot: false,
        playersCount: 0,
        registrationsCount: 0,
        usersCount: 0,
        lastSaved: null,
        samplePlayerNames: [],
      };
    }
  },

  async restoreAllData(): Promise<{
    success: boolean;
    restoredPlayersCount: number;
    restoredRegistrationsCount: number;
    restoredUsersCount: number;
    database: AcademyDatabase;
    message?: string;
  }> {
    const res = await authenticatedFetch('/api/database/restore-all-data', {
      method: 'POST',
      headers: await getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Gagal memulihkan seluruh data akademi.');
    const result = await res.json();
    if (result.database) {
      safeSetDatabaseCache(result.database);
    }
    return result;
  },

  async restoreOfficial20Players(): Promise<AcademyDatabase> {
    const res = await this.restoreAllData();
    return res.database;
  },

  async deleteTestPlayers(): Promise<{ count: number; remainingPlayers: number; database: AcademyDatabase }> {
    const res = await authenticatedFetch('/api/database/delete-test-players', {
      method: 'POST',
      headers: await getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Gagal membersihkan data uji coba.');
    const result = await res.json();
    if (result.database) {
      safeSetDatabaseCache(result.database);
    }
    return result;
  },

  async restoreBackup(
    backupData: any,
    mode: 'replace' | 'merge' = 'replace'
  ): Promise<{
    success: boolean;
    restoredPlayersCount: number;
    restoredRegistrationsCount: number;
    restoredSessionsCount: number;
    restoredUsersCount: number;
    database: AcademyDatabase;
  }> {
    const res = await authenticatedFetch('/api/database/restore-backup', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ backup: backupData, mode }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal memulihkan berkas cadangan.');
    }
    const result = await res.json();
    if (result.database) {
      safeSetDatabaseCache(result.database, true);
    }
    return result;
  },

  async resetData(): Promise<AcademyDatabase> {
    const res = await authenticatedFetch('/api/reset-data', {
      method: 'POST',
      headers: await getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Gagal mereset data.');
    const result = await res.json();
    clearDatabaseCache();
    safeSetDatabaseCache(result.database, true);
    return result.database;
  },

  // --- Players ---
  async createPlayer(playerData: Partial<Player>): Promise<Player> {
    const res = await authenticatedFetch('/api/players', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(playerData),
    });
    return parseApiResponse<Player>(res, 'Gagal menambahkan pemain');
  },

  async updatePlayer(id: string, updates: Partial<Player>): Promise<Player> {
    const res = await authenticatedFetch(`/api/players/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates),
    });
    return parseApiResponse<Player>(res, 'Gagal memperbarui data pemain');
  },

  async archivePlayer(id: string, archived: boolean): Promise<Player> {
    const res = await authenticatedFetch(`/api/players/${encodeURIComponent(id)}/archive`, {
      method: 'PATCH',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ archived }),
    });
    return parseApiResponse<Player>(res, 'Gagal mengubah status arsip pemain');
  },

  async deletePlayer(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/players/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal menghapus data pemain dari server');
    }
    try {
      const cachedStr = safeStorage.getItem(LOCAL_STORAGE_KEY);
      if (cachedStr) {
        const parsed = JSON.parse(cachedStr);
        if (Array.isArray(parsed.players)) {
          parsed.players = parsed.players.filter((p: any) => p && p.id !== id);
          safeStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
        }
      }
    } catch {
      // ignore
    }
    return true;
  },

  async importPlayersCsv(players: Partial<Player>[]): Promise<{ count: number; players: Player[] }> {
    const res = await authenticatedFetch('/api/players/import-csv', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ players }),
    });
    return parseApiResponse<{ count: number; players: Player[] }>(res, 'Gagal mengimpor daftar pemain');
  },

  // --- Sessions ---
  async getSessions(): Promise<TrainingSession[]> {
    const res = await authenticatedFetch('/api/sessions', {
      headers: await getAuthHeaders(),
    });
    return parseApiResponse<TrainingSession[]>(res, 'Gagal memuat daftar sesi latihan');
  },

  async createSession(sessionData: Partial<TrainingSession>): Promise<TrainingSession> {
    const res = await authenticatedFetch('/api/sessions', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(sessionData),
    });
    return parseApiResponse<TrainingSession>(res, 'Gagal membuat sesi latihan');
  },

  async updateSession(id: string, updates: Partial<TrainingSession>): Promise<TrainingSession> {
    const res = await authenticatedFetch(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates),
    });
    return parseApiResponse<TrainingSession>(res, 'Gagal memperbarui sesi latihan');
  },

  async deleteSession(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    return res.ok;
  },

  // --- Attendance ---
  async batchSaveAttendance(
    sessionId: string,
    records: Array<{
      playerId: string;
      status: AttendanceRecord['status'];
      actualMinutes: number;
      notes?: string;
    }>
  ): Promise<AttendanceRecord[]> {
    const res = await authenticatedFetch('/api/attendance/batch', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ sessionId, records }),
    });
    return parseApiResponse<AttendanceRecord[]>(res, 'Gagal menyimpan kehadiran');
  },

  // --- Training Load ---
  async batchSaveTrainingLoad(
    sessionId: string,
    records: Array<{
      playerId: string;
      actualDurationMinutes: number;
      rpe: number | null;
      playerResponseNotes?: string;
    }>
  ): Promise<TrainingLoadRecord[]> {
    const res = await authenticatedFetch('/api/training-load/batch', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ sessionId, records }),
    });
    return parseApiResponse<TrainingLoadRecord[]>(res, 'Gagal menyimpan beban latihan');
  },

  // --- Evaluations ---
  async saveEvaluation(
    data: Partial<TechnicalTacticalEvaluation>,
    id?: string
  ): Promise<TechnicalTacticalEvaluation> {
    const res = await authenticatedFetch('/api/evaluations', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ ...data, id }),
    });
    return parseApiResponse<TechnicalTacticalEvaluation>(res, 'Gagal menyimpan evaluasi teknik & taktik');
  },

  async deleteEvaluation(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/evaluations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    return res.ok;
  },

  // --- Motor Tests ---
  async saveMotorTestResult(
    data: Partial<MotorTestResult>,
    id?: string
  ): Promise<MotorTestResult> {
    const res = await authenticatedFetch('/api/motor-test-results', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ ...data, id }),
    });
    if (!res.ok) throw new Error('Gagal menyimpan hasil tes fisik/motorik');
    return res.json();
  },

  async togglePublishMotorTestResult(id: string, published: boolean): Promise<MotorTestResult> {
    const res = await authenticatedFetch(`/api/motor-test-results/${encodeURIComponent(id)}/publish`, {
      method: 'PATCH',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ published }),
    });
    if (!res.ok) throw new Error('Gagal memperbarui status publikasi hasil tes');
    return res.json();
  },

  async batchPublishMotorTestResults(ids: string[], published: boolean): Promise<{ success: boolean; count: number }> {
    const res = await authenticatedFetch('/api/motor-test-results/batch-publish', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ ids, published }),
    });
    if (!res.ok) throw new Error('Gagal memublikasikan kumpulan hasil tes');
    return res.json();
  },

  async deleteMotorTestResult(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/motor-test-results/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    return res.ok;
  },

  // --- LTAD Goals ---
  async saveLtadGoal(data: Partial<LtadGoal>, id?: string): Promise<LtadGoal> {
    const res = await authenticatedFetch('/api/ltad-goals', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ ...data, id }),
    });
    return parseApiResponse<LtadGoal>(res, 'Gagal menyimpan target LTAD');
  },

  async deleteLtadGoal(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/ltad-goals/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    return res.ok;
  },

  // --- Promotion Reviews ---
  async savePromotionReview(
    data: Partial<PromotionReview>,
    id?: string
  ): Promise<PromotionReview> {
    const res = await authenticatedFetch('/api/promotion-reviews', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ ...data, id }),
    });
    return parseApiResponse<PromotionReview>(res, 'Gagal menyimpan evaluasi promosi');
  },

  async deletePromotionReview(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/promotion-reviews/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    return res.ok;
  },

  // --- Users & Coaches ---
  async getUsers(): Promise<User[]> {
    const res = await authenticatedFetch('/api/users', {
      headers: await getAuthHeaders(),
    });
    return parseApiResponse<User[]>(res, 'Gagal mengambil daftar akun pengguna');
  },

  async updateUser(id: string, updates: Partial<User>): Promise<User> {
    const res = await authenticatedFetch(`/api/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates),
    });
    return parseApiResponse<User>(res, 'Gagal memperbarui profil pengguna');
  },

  async createUser(userData: Partial<User>): Promise<User> {
    const res = await authenticatedFetch('/api/users', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(userData),
    });
    return parseApiResponse<User>(res, 'Gagal menambahkan pengguna/pelatih');
  },

  async deleteUser(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    return res.ok;
  },

  // --- Teams ---
  async updateTeam(id: string, updates: Partial<Team>): Promise<Team> {
    const res = await authenticatedFetch(`/api/teams/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates),
    });
    return parseApiResponse<Team>(res, 'Gagal memperbarui data tim');
  },

  async createTeam(teamData: Partial<Team>): Promise<Team> {
    const res = await authenticatedFetch('/api/teams', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(teamData),
    });
    return parseApiResponse<Team>(res, 'Gagal menambahkan tim');
  },

  async deleteTeam(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/teams/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    return res.ok;
  },

  // --- Motor Tests ---
  async createMotorTest(testData: Partial<MotorTest>): Promise<MotorTest> {
    const res = await authenticatedFetch('/api/motor-tests', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(testData),
    });
    return parseApiResponse<MotorTest>(res, 'Gagal menambahkan tes motorik');
  },

  async updateMotorTest(id: string, updates: Partial<MotorTest>): Promise<MotorTest> {
    const res = await authenticatedFetch(`/api/motor-tests/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates),
    });
    return parseApiResponse<MotorTest>(res, 'Gagal memperbarui tes motorik');
  },

  async deleteMotorTest(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/motor-tests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    return res.ok;
  },

  // --- Self-Service Player Registrations ---
  async getRegistrations(): Promise<PlayerRegistration[]> {
    const res = await authenticatedFetch('/api/registrations', {
      headers: await getAuthHeaders(),
    });
    return parseApiResponse<PlayerRegistration[]>(res, 'Gagal mengambil data pendaftaran');
  },

  async getRegistrationById(id: string): Promise<PlayerRegistration> {
    const res = await authenticatedFetch(`/api/registrations/${encodeURIComponent(id)}`, {
      headers: await getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Pendaftaran tidak ditemukan');
    return res.json();
  },

  async checkDuplicatePlayer(fullName: string, birthDate: string): Promise<{ isDuplicate: boolean; matchedPlayer?: Player; message?: string }> {
    const params = new URLSearchParams({ fullName, birthDate });
    const res = await authenticatedFetch(`/api/registrations/check-duplicate?${params.toString()}`, {
      headers: await getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Gagal memeriksa data ganda');
    return res.json();
  },

  async createRegistration(data: Partial<PlayerRegistration>): Promise<PlayerRegistration> {
    const res = await authenticatedFetch('/api/registrations', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(data),
    });
    return parseApiResponse<PlayerRegistration>(res, 'Gagal mengirim formulir pendaftaran');
  },

  async updateRegistration(id: string, updates: Partial<PlayerRegistration>): Promise<PlayerRegistration> {
    const res = await authenticatedFetch(`/api/registrations/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates),
    });
    return parseApiResponse<PlayerRegistration>(res, 'Gagal memperbarui formulir pendaftaran');
  },

  async approveRegistration(
    id: string,
    options: { teamId: string; adminNotes?: string; reviewerName: string; overrideDuplicate?: boolean }
  ): Promise<{ success: boolean; registration: PlayerRegistration; player: Player }> {
    const res = await authenticatedFetch(`/api/registrations/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(options),
    });
    return parseApiResponse<{ success: boolean; registration: PlayerRegistration; player: Player }>(
      res,
      'Gagal menyetujui pendaftaran'
    );
  },

  async rejectRegistration(
    id: string,
    options: { reason: string; reviewerName: string }
  ): Promise<{ success: boolean; registration: PlayerRegistration }> {
    const res = await authenticatedFetch(`/api/registrations/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(options),
    });
    return parseApiResponse<{ success: boolean; registration: PlayerRegistration }>(
      res,
      'Gagal menolak pendaftaran'
    );
  },

  async requestRevisionRegistration(
    id: string,
    options: { notes: string; reviewerName: string }
  ): Promise<{ success: boolean; registration: PlayerRegistration }> {
    const res = await authenticatedFetch(`/api/registrations/${encodeURIComponent(id)}/request-revision`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(options),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal meminta perbaikan pendaftaran');
    }
    return res.json();
  },

  async deleteRegistration(id: string): Promise<boolean> {
    const res = await authenticatedFetch(`/api/registrations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    });
    return res.ok;
  },

  // --- PARENT PORTAL METHODS ---
  async getParentInviteCodes(): Promise<ParentInviteCode[]> {
    const res = await authenticatedFetch('/api/parent/invite-codes', {
      headers: await getAuthHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  async createParentInviteCode(playerId: string, createdBy: string = 'Admin', relationship: string = 'Wali'): Promise<ParentInviteCode> {
    const res = await authenticatedFetch('/api/parent/invite-codes', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ playerId, createdBy, relationship }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal membuat kode undangan');
    }
    return res.json();
  },

  async getParentLinkRequests(): Promise<ParentLinkRequest[]> {
    const res = await authenticatedFetch('/api/parent/link-requests', {
      headers: await getAuthHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  async createParentLinkRequest(data: {
    parentId: string;
    parentName: string;
    parentEmail: string;
    parentPhone?: string;
    relationship: string;
    playerId: string;
    inviteCodeUsed?: string;
    notes?: string;
  }): Promise<ParentLinkRequest> {
    const res = await authenticatedFetch('/api/parent/link-requests', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal mengirim permintaan tautan');
    }
    return res.json();
  },

  async approveParentLinkRequest(id: string, adminName: string = 'Admin'): Promise<ParentLinkRequest> {
    const res = await authenticatedFetch(`/api/parent/link-requests/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ adminName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal menyetujui permintaan tautan');
    }
    return res.json();
  },

  async rejectParentLinkRequest(id: string, reason: string, adminName: string = 'Admin'): Promise<ParentLinkRequest> {
    const res = await authenticatedFetch(`/api/parent/link-requests/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ reason, adminName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal menolak permintaan tautan');
    }
    return res.json();
  },

  async linkParentToPlayer(parentId: string, playerId: string, adminName: string = 'Admin'): Promise<boolean> {
    const res = await authenticatedFetch('/api/parent/direct-link', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ parentId, playerId, adminName }),
    });
    return res.ok;
  },

  async unlinkParentFromPlayer(parentId: string, playerId: string, adminName: string = 'Admin'): Promise<boolean> {
    const res = await authenticatedFetch('/api/parent/direct-unlink', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ parentId, playerId, adminName }),
    });
    return res.ok;
  },

  async parentUpdateChildBasicInfo(parentId: string, playerId: string, updates: any): Promise<Player> {
    const res = await authenticatedFetch(`/api/parent/child/${encodeURIComponent(playerId)}/basic-info`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ parentId, updates }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal memperbarui data anak');
    }
    return res.json();
  },

  async getChildIdentityChangeRequests(): Promise<ChildIdentityChangeRequest[]> {
    const res = await authenticatedFetch('/api/parent/identity-requests', {
      headers: await getAuthHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  async createChildIdentityChangeRequest(data: {
    parentId: string;
    playerId: string;
    field: string;
    proposedValue: string;
    reason: string;
  }): Promise<ChildIdentityChangeRequest> {
    const res = await authenticatedFetch('/api/parent/identity-requests', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal mengajukan perubahan identitas');
    }
    return res.json();
  },

  async approveChildIdentityChangeRequest(id: string, adminName: string = 'Admin'): Promise<ChildIdentityChangeRequest> {
    const res = await authenticatedFetch(`/api/parent/identity-requests/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ adminName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal menyetujui pengajuan');
    }
    return res.json();
  },

  async rejectChildIdentityChangeRequest(id: string, adminNotes: string, adminName: string = 'Admin'): Promise<ChildIdentityChangeRequest> {
    const res = await authenticatedFetch(`/api/parent/identity-requests/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ adminNotes, adminName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal menolak pengajuan');
    }
    return res.json();
  },

  async getParentAuditLogs(playerId?: string): Promise<ParentAuditLog[]> {
    const url = playerId ? `/api/parent/audit-logs?playerId=${encodeURIComponent(playerId)}` : '/api/parent/audit-logs';
    const res = await authenticatedFetch(url, {
      headers: await getAuthHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  async registerParent(data: {
    name: string;
    email: string;
    password?: string;
    phone?: string;
    relationship?: string;
    inviteCode?: string;
    avatarUrl?: string;
  }): Promise<{ user: User; linkedPlayerId?: string }> {
    const res = await authenticatedFetch('/api/parent/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Gagal mendaftar akun orang tua');
    }
    return res.json();
  },

  async calculateAiSportsScientist(input: {
    nama: string;
    usia: number;
    cluster: string;
    durationMinutes: number;
    rpe: number;
    avgHr?: number | null;
    weeklyLoadsByDay?: Record<string, number>;
  }): Promise<AiSportsScientistResult> {
    const usia = Math.max(5, Number(input.usia) || 10);
    const duration = Math.max(0, Number(input.durationMinutes) || 0);
    const rpe = Math.min(10, Math.max(1, Number(input.rpe) || 1));
    const srpeLoadScore = Math.round(duration * rpe);

    const hrMaxEstimate = Math.round(208 - 0.7 * usia);
    const avgHrNum =
      input.avgHr !== null && input.avgHr !== undefined && !Number.isNaN(Number(input.avgHr)) && Number(input.avgHr) > 0
        ? Number(input.avgHr)
        : null;

    let estimasiHrtss: number | null = null;
    if (avgHrNum !== null && hrMaxEstimate > 0) {
      const hrFraction = Math.min(1.1, Math.max(0.3, avgHrNum / hrMaxEstimate));
      const intensityFactor = hrFraction >= 0.85 ? 1.25 : hrFraction >= 0.7 ? 1.0 : 0.75;
      estimasiHrtss = Math.round(duration * hrFraction * intensityFactor);
    }

    const statusBeban =
      srpeLoadScore < 250 ? 'Ringan' : srpeLoadScore <= 500 ? 'Optimal' : 'Berat';

    const daysOrder = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
    const jsDayIndex = new Date().getDay(); // 0 = Minggu .. 6 = Sabtu
    const todayIndonesianDay = daysOrder[jsDayIndex === 0 ? 6 : jsDayIndex - 1];
    const providedMap = input.weeklyLoadsByDay || {};

    const titikData = daysOrder.map((hari) => ({
      hari,
      skor_beban:
        hari === todayIndonesianDay
          ? srpeLoadScore
          : Math.round(Number(providedMap[hari] || 0)),
    }));

    const analisisFisiologis =
      statusBeban === 'Optimal'
        ? `${input.nama} (${usia} tahun, ${input.cluster}) mencatatkan beban sRPE ${srpeLoadScore} AU dari ${duration} menit sesi dengan RPE ${rpe}/10. Beban berada pada zona optimal adaptasi aerobik dan neuromuskular anak.${
            estimasiHrtss !== null ? ` Estimasi beban kardiovaskular terukur sebesar ${estimasiHrtss} TSS (HRmax estimasi ${hrMaxEstimate} bpm).` : ''
          }`
        : statusBeban === 'Ringan'
        ? `${input.nama} (${usia} tahun) berada pada zona beban ringan (${srpeLoadScore} AU, ${duration} menit, RPE ${rpe}/10). Kondisi ini baik untuk fase pemulihan aktif, penguatan koordinasi dasar, dan penyempurnaan teknik sentuhan bola.`
        : `${input.nama} (${usia} tahun) mengalami beban sesi kategori tinggi (${srpeLoadScore} AU, ${duration} menit, RPE ${rpe}/10). Perlu pemantauan gejala kelelahan otot usia pertumbuhan dan penyesuaian volume latihan berikutnya.`;

    const rekomendasiNutrisiHidrasi =
      statusBeban === 'Berat'
        ? 'Pastikan hidrasi bertahap 400–600 ml air mineral atau cairan elektrolit ringan dalam 45 menit pasca-latihan, diikuti asupan karbohidrat kompleks dan protein berkualitas untuk pemulihan glikogen dan jaringan otot.'
        : 'Berikan air putih 250–400 ml segera setelah pendinginan serta camilan sehat tinggi karbohidrat alami (pisang/roti gandum) dan protein ringan dalam 60 menit pasca-latihan.';

    const rencanaSesiBesok =
      statusBeban === 'Berat'
        ? 'Terapkan sesi pemulihan aktif (active recovery) berintensitas rendah: rondo ringan, latihan passing akurasi jarak dekat, peregangan dinamis, dan evaluasi kesiapan fisik sebelum menaikkan intensitas.'
        : statusBeban === 'Optimal'
        ? 'Pertahankan variasi small-sided games berdurasi pendek dengan jeda istirahat terstruktur (rasio kerja:istirahat 1:1.5) untuk menjaga kualitas teknik dan kelincahan usia perkembangan.'
        : 'Dapat ditingkatkan secara bertahap pada koordinasi kelincahan, penguasaan bola 1v1, dan permainan kelompok kecil dengan target RPE 5–6.';

    return {
      atlet: {
        nama: input.nama,
        usia,
        cluster: input.cluster,
      },
      hasil_kalkulasi: {
        srpe_load_score: srpeLoadScore,
        estimasi_hrtss: estimasiHrtss,
        status_beban: statusBeban,
      },
      grafik_garis_tren_beban: {
        judul_grafik: 'Tren Akumulasi sRPE Load Mingguan (Data Aktual)',
        sumbu_x_label: 'Hari dalam Seminggu',
        sumbu_y_label: 'Skor Beban (sRPE Load)',
        titik_data: titikData,
      },
      report_pelatih: {
        analisis_fisiologis: analisisFisiologis,
        rekomendasi_nutrisi_hidrasi: rekomendasiNutrisiHidrasi,
        rencana_sesi_besok: rencanaSesiBesok,
      },
    };
  },
};

