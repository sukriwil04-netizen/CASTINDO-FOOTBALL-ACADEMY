import type { Plugin, ViteDevServer } from 'vite';
import { DatabaseStore } from './database.ts';
import url from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { AI_SPORTS_SCIENTIST_PROMPT } from '../src/types/sportsScience.ts';
import {
  AuthDependencies,
  authenticateFirebaseRequest,
  isAdminAuth,
  isHeadCoachOrAdminAuth,
  isStaffAuth,
} from './authMiddleware.ts';
import { AppVersionStore, getDeployedBuildMetadata } from './versionStore.ts';

export interface AcademyApiMiddlewareOptions {
  authDeps?: AuthDependencies;
  dbStore?: DatabaseStore;
  versionStore?: AppVersionStore;
  allowedOrigins?: string[];
}

export const DEFAULT_KNOWN_APP_ORIGINS = [
  'https://castindo-football-academy.ai.studio',
  'https://ais-dev-2omz5uxocvow7of3uvthxe-914986091414.asia-southeast1.run.app',
  'https://ais-pre-2omz5uxocvow7of3uvthxe-914986091414.asia-southeast1.run.app',
  'https://localhost',
  'capacitor://localhost',
];

export function normalizeOrigin(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*') return null;
  if (trimmed.toLowerCase() === 'capacitor://localhost') {
    return 'capacitor://localhost';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return `${parsed.protocol}//${parsed.host}`.toLowerCase();
  } catch {
    return null;
  }
}

export function resolveAllowedOrigins(extraOrigins: string[] = []): Set<string> {
  const allowed = new Set<string>();
  const rawList: string[] = [];

  for (const envKey of ['ALLOWED_ORIGINS', 'CORS_ORIGIN']) {
    const val = process.env[envKey];
    if (val) {
      rawList.push(...val.split(','));
    }
  }
  for (const singleEnvKey of ['APP_URL', 'VITE_APP_URL']) {
    const val = process.env[singleEnvKey];
    if (val) rawList.push(val);
  }
  rawList.push(...DEFAULT_KNOWN_APP_ORIGINS, ...extraOrigins);

  if (process.env.NODE_ENV !== 'production') {
    rawList.push(
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:5173',
      'http://127.0.0.1:5173'
    );
  }

  for (const candidate of rawList) {
    const normalized = normalizeOrigin(candidate);
    if (normalized) allowed.add(normalized);
  }

  return allowed;
}

function isSameServerHostOrigin(normalizedOrigin: string, req: any): boolean {
  try {
    const originHost = new URL(normalizedOrigin).host.toLowerCase();
    const rawForwardedHost = req.headers?.['x-forwarded-host'];
    const rawHost = req.headers?.host;
    const candidates = [rawForwardedHost, rawHost]
      .flatMap((v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []))
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean);
    return candidates.includes(originHost);
  } catch {
    return false;
  }
}

const LEGACY_AUTH_ROUTES = new Set([
  '/api/auth/setup-admin',
  '/api/auth/recover-admin',
  '/api/auth/login',
  '/api/auth/register-parent',
  '/api/auth/register-coach',
  '/api/auth/register-parent-athlete',
  '/api/parent/register',
]);

const COACH_ALLOWED_PLAYER_UPDATE_FIELDS = new Set([
  'coachNotes',
  'coachNotesForParent',
  'parentRecommendations',
  'individualTarget',
]);

const MAX_JSON_BODY_BYTES = 12 * 1024 * 1024; // 12MB cap

// Helper to parse JSON body from incoming Node HTTP or Express request
function parseBody(req: any): Promise<any> {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    if (req.body.length > MAX_JSON_BODY_BYTES) {
      return Promise.resolve({});
    }
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch {
      return Promise.resolve({});
    }
  }
  if (req.readableEnded || req.complete) {
    return Promise.resolve({});
  }
  return new Promise((resolve) => {
    let body = '';
    let byteCount = 0;
    let settled = false;
    const finish = (val: any) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => {
      finish({});
    }, 2000);
    req.on('data', (chunk: any) => {
      const len = Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
      byteCount += len;
      if (byteCount > MAX_JSON_BODY_BYTES) {
        finish({});
        if (typeof req.pause === 'function') req.pause();
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      if (settled) return;
      try {
        finish(body ? JSON.parse(body) : {});
      } catch {
        finish({});
      }
    });
    req.on('error', () => {
      finish({});
    });
  });
}

function sendJson(res: any, status: number, data: any) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(status).json(data);
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

export function createAcademyApiMiddleware(options: AcademyApiMiddlewareOptions = {}) {
  return async (req: any, res: any, next: any) => {
    const parsedUrl = url.parse(req.url || '', true);
    const rawPath = req.path || parsedUrl.pathname || '';
    const pathname = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;

    // Only intercept /api/* routes
    if (!pathname.startsWith('/api')) {
      return next();
    }

    // Enforce strict CORS origin allowlist (never emit wildcard '*')
    res.setHeader('Vary', 'Origin');
    const rawOriginHeader = req.headers?.origin;
    const originValue = Array.isArray(rawOriginHeader) ? rawOriginHeader[0] : rawOriginHeader;
    let approvedCorsOrigin: string | null = null;

    if (typeof originValue === 'string' && originValue.trim().length > 0) {
      const normalizedOrigin = normalizeOrigin(originValue);
      const allowedOrigins = resolveAllowedOrigins(options.allowedOrigins);
      const isAllowed =
        Boolean(normalizedOrigin) &&
        (allowedOrigins.has(normalizedOrigin!) || isSameServerHostOrigin(normalizedOrigin!, req));

      if (!isAllowed) {
        return sendJson(res, 403, {
          code: 'CORS_ORIGIN_FORBIDDEN',
          error: 'Origin tidak diizinkan untuk mengakses API backend CASTINDO Football Academy.',
        });
      }

      approvedCorsOrigin = normalizedOrigin;
      res.setHeader('Access-Control-Allow-Origin', approvedCorsOrigin!);
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '600');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const dbStore = options.dbStore ?? DatabaseStore.getInstance();
    const versionStore = options.versionStore ?? AppVersionStore.getInstance();
    const method = req.method || 'GET';

    try {
      // ==========================================
      // 1. PUBLIC ENDPOINTS (MINIMAL NON-SENSITIVE ONLY)
      // ==========================================
      if (pathname === '/api/health' && method === 'GET') {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        const deployedBuild = getDeployedBuildMetadata();
        return sendJson(res, 200, {
          ok: true,
          status: 'healthy',
          service: 'castindo-football-academy',
          version: deployedBuild.version,
          timestamp: new Date().toISOString(),
        });
      }

      if (pathname === '/api/app-version' && method === 'GET') {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        const deployedBuild = getDeployedBuildMetadata();
        return sendJson(res, 200, {
          ...versionStore.getManifest(),
          deployedBuild,
          serverTime: new Date().toISOString(),
        });
      }

      if (pathname === '/api/app-version/events' && method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          Vary: 'Origin',
          ...(approvedCorsOrigin ? { 'Access-Control-Allow-Origin': approvedCorsOrigin } : {}),
        });

        const getVersionSnapshotPayload = () => {
          const manifest = versionStore.getManifest();
          const deployedBuild = getDeployedBuildMetadata();
          return {
            manifestVersion: manifest.version,
            manifestUpdatedAt: manifest.updatedAt,
            buildVersion: deployedBuild.version,
            buildTime: deployedBuild.buildTime,
            buildFingerprint: deployedBuild.buildFingerprint || '',
            serverTime: new Date().toISOString(),
          };
        };

        let lastSnapshot = getVersionSnapshotPayload();
        let lastKey = `${lastSnapshot.manifestVersion}|${lastSnapshot.manifestUpdatedAt}|${lastSnapshot.buildFingerprint}`;
        let lastPingAt = Date.now();

        res.write(`event: version_state\ndata: ${JSON.stringify(lastSnapshot)}\n\n`);

        const timer = setInterval(() => {
          if (res.writableEnded || res.destroyed) {
            clearInterval(timer);
            return;
          }
          try {
            const next = getVersionSnapshotPayload();
            const nextKey = `${next.manifestVersion}|${next.manifestUpdatedAt}|${next.buildFingerprint}`;
            if (nextKey !== lastKey) {
              lastKey = nextKey;
              lastSnapshot = next;
              res.write(`event: version_update\ndata: ${JSON.stringify(next)}\n\n`);
            } else if (Date.now() - lastPingAt >= 25000) {
              lastPingAt = Date.now();
              res.write(': ping\n\n');
            }
          } catch {
            clearInterval(timer);
          }
        }, 4000);

        if (typeof timer.unref === 'function') {
          timer.unref();
        }

        const cleanup = () => {
          clearInterval(timer);
        };
        req.on('close', cleanup);
        res.on('close', cleanup);
        return;
      }

      if (pathname === '/api/app-version/android-manifest' && method === 'GET') {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        return sendJson(res, 200, versionStore.getAndroidUpdateManifest());
      }

      if (pathname === '/api/public/academy-info' && method === 'GET') {
        return sendJson(res, 200, {
          academyName: 'CASTINDO FOOTBALL ACADEMY',
          tagline: 'Pembinaan Sepak Bola Usia Dini Berbasis LTAD & Format 7v7',
          ageGroup: 'Kelahiran 2016–2017 (U-8 / U-9 & U-9 / U-10)',
          curriculum: 'Long-Term Athlete Development (Active Start & FUNdamentals)',
          philosophy:
            'Prioritas pada sentuhan bola tinggi, kegembiraan bermain 1v1, beban terukur Session-RPE, dan evaluasi berkala.',
          teams: dbStore.getTeams(),
        });
      }

      if (pathname === '/api/auth/admin-setup-status' && method === 'GET') {
        return sendJson(res, 200, { isConfigured: dbStore.isAdminSetupCompleted() });
      }

      // Disable legacy password/JSON/synthetic-token endpoints
      if (LEGACY_AUTH_ROUTES.has(pathname) && method === 'POST') {
        return sendJson(res, 410, {
          code: 'LEGACY_AUTH_DISABLED',
          error:
            'Endpoint autentikasi lama dinonaktifkan demi keamanan. Gunakan Firebase Authentication (Google Sign-In) dengan ID Token yang valid.',
        });
      }

      // ==========================================
      // 2. AUTHENTICATION CHECK FOR ALL PRIVATE APIS (FIREBASE ADMIN SDK)
      // ==========================================
      const authResult = await authenticateFirebaseRequest(req, options.authDeps);
      if (!authResult.ok) {
        return sendJson(res, authResult.status, {
          error: authResult.error,
          code: authResult.code,
        });
      }

      const authenticatedUser = authResult.user;
      const isAdmin = isAdminAuth(authenticatedUser);
      const isStaff = isStaffAuth(authenticatedUser);
      const isHeadCoachOrAdmin = isHeadCoachOrAdminAuth(authenticatedUser);
      const isParentRole = authenticatedUser.role === 'parent';
      const isApprovedParent = isParentRole && authenticatedUser.status === 'approved';
      const linkedPlayerIds = authenticatedUser.linkedPlayerIds || [];

      if (pathname === '/api/app-version' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya Administrator yang dapat menerbitkan versi aplikasi baru.',
          });
        }
        const body = await parseBody(req);
        try {
          const updated = versionStore.publishVersion(
            body,
            authenticatedUser.name || authenticatedUser.email || 'Administrator'
          );
          return sendJson(res, 200, {
            success: true,
            manifest: updated,
          });
        } catch (err: any) {
          return sendJson(res, 400, {
            error: err?.message || 'Gagal menerbitkan konfigurasi versi baru.',
          });
        }
      }

      // Current User Profile check (sourced strictly from verified Firebase Auth + Firestore)
      if (pathname === '/api/auth/me' && method === 'GET') {
        return sendJson(res, 200, { user: authenticatedUser });
      }

      // --- Database Bootstrap / Sync / Diagnostics (Strictly Scoped & Protected) ---
      if (pathname === '/api/database' && method === 'GET') {
        return sendJson(res, 200, dbStore.getScopedDatabase(authenticatedUser as any));
      }

      if (pathname === '/api/database/version' && method === 'GET') {
        const db = dbStore.getDatabase();
        return sendJson(res, 200, {
          version: dbStore.getVersion(),
          lastUpdated: dbStore.getLastUpdated(),
          playersCount: isStaff ? db.players.length : linkedPlayerIds.length,
        });
      }

      if (pathname === '/api/database/health-stats' && method === 'GET') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Statistik kesehatan basis data hanya dapat diakses oleh staf akademi.',
          });
        }
        const db = dbStore.getDatabase();
        return sendJson(res, 200, {
          playersCount: db.players.length,
          registrationsCount: isAdmin ? (db.playerRegistrations || []).length : 0,
          usersCount: isAdmin ? db.users.length : 1,
          lastUpdated: db.meta?.lastUpdated || null,
          version: dbStore.getVersion(),
        });
      }

      if (pathname === '/api/database/events' && method === 'GET') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Aliran event server hanya tersedia untuk staf terverifikasi.',
          });
        }
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
          'Vary': 'Origin',
          ...(approvedCorsOrigin ? { 'Access-Control-Allow-Origin': approvedCorsOrigin } : {}),
        });
        res.write(
          `data: ${JSON.stringify({ type: 'connected', version: dbStore.getVersion(), lastUpdated: dbStore.getLastUpdated() })}\n\n`
        );

        const unsubscribe = dbStore.subscribeChanges((event) => {
          try {
            res.write(`data: ${JSON.stringify(event)}\n\n`);
          } catch {
            // client connection ended
          }
        });

        const keepAlive = setInterval(() => {
          try {
            res.write(': keep-alive\n\n');
          } catch {
            clearInterval(keepAlive);
          }
        }, 15000);

        req.on('close', () => {
          clearInterval(keepAlive);
          unsubscribe();
        });
        return;
      }

      if (pathname === '/api/database/sync-from-client' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang berwenang menyinkronkan data cadangan ke server.',
          });
        }
        const body = await parseBody(req);
        const recoveryResult = dbStore.mergeAndRecoverClientData(body);
        return sendJson(res, 200, {
          success: true,
          ...recoveryResult,
          database: dbStore.getScopedDatabase(authenticatedUser as any),
        });
      }

      if (pathname === '/api/seed-demo' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat mengatur ulang database demo.',
          });
        }
        dbStore.seedDemoData();
        return sendJson(res, 200, {
          success: true,
          database: dbStore.getScopedDatabase(authenticatedUser as any),
        });
      }

      if (pathname === '/api/database/recovery-snapshot-info' && method === 'GET') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Informasi snapshot pemulihan hanya dapat diakses administrator.',
          });
        }
        const info = dbStore.getRecoverySnapshotInfo();
        return sendJson(res, 200, info);
      }

      if (
        (pathname === '/api/database/restore-all-data' ||
          pathname === '/api/database/restore-official-20') &&
        method === 'POST'
      ) {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang berwenang memulihkan seluruh data.',
          });
        }
        const result = dbStore.restoreAllData();
        return sendJson(res, 200, {
          ...result,
          database: dbStore.getScopedDatabase(authenticatedUser as any),
        });
      }

      if (pathname === '/api/database/delete-test-players' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang berwenang menghapus data uji coba.',
          });
        }
        const result = dbStore.deleteTestPlayers();
        return sendJson(res, 200, {
          success: true,
          ...result,
          database: dbStore.getScopedDatabase(authenticatedUser as any),
        });
      }

      if (pathname === '/api/database/restore-backup' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang berwenang memulihkan berkas cadangan.',
          });
        }
        const body = await parseBody(req);
        try {
          const backupData = body.backup || body;
          const mode = body.mode === 'merge' ? 'merge' : 'replace';
          const result = dbStore.restoreFromBackup(backupData, mode);
          return sendJson(res, 200, {
            ...result,
            database: dbStore.getScopedDatabase(authenticatedUser as any),
          });
        } catch (err: any) {
          return sendJson(res, 400, { error: err.message || 'Gagal memproses berkas cadangan' });
        }
      }

      if ((pathname === '/api/reset-data' || pathname === '/api/database/reset') && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat mereset data.',
          });
        }
        dbStore.resetDatabase();
        return sendJson(res, 200, {
          success: true,
          database: dbStore.getScopedDatabase(authenticatedUser as any),
        });
      }

      // --- AI Sports Scientist Calculator (Authenticated Users Only) ---
      if (pathname === '/api/sports-science/ai-calculator' && method === 'POST') {
        const body = await parseBody(req);
        const nama = body.nama || body.name || 'Pemain Muda CFA';
        const usia = Number(body.usia || body.age) || 9;
        const cluster = body.cluster || 'U-8 / U-9 (Kelahiran 2016-2017)';
        const durationMinutes = Math.max(1, Number(body.durationMinutes) || 75);
        const rpe = Math.max(1, Math.min(10, Number(body.rpe) || 6));
        const avgHr = body.avgHr ? Number(body.avgHr) : null;

        const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
        if (apiKey) {
          try {
            const ai = new GoogleGenAI({ apiKey });
            const userContent = `DATA INPUT ATLET:
- Nama: ${nama}
- Usia: ${usia}
- Cluster: ${cluster}
- Durasi Latihan: ${durationMinutes} menit
- Skala RPE: ${rpe} (1-10)
- Rata-rata Detak Jantung (Avg HR): ${avgHr ? `${avgHr} bpm` : 'null'}

Lakukan perhitungan sRPE Load dan estimasi hrTSS secara matematis persis sesuai instruksi, lalu keluarkan JSON bersih.`;

            const response = await ai.models.generateContent({
              model: 'gemini-3.8-flash',
              contents: [
                {
                  role: 'user',
                  parts: [{ text: `${AI_SPORTS_SCIENTIST_PROMPT}\n\n${userContent}` }],
                },
              ],
              config: {
                responseMimeType: 'application/json',
              },
            });

            let rawText = response.text || '';
            rawText = rawText
              .trim()
              .replace(/^```json\s*/i, '')
              .replace(/^```\s*/i, '')
              .replace(/```$/i, '')
              .trim();
            const parsed = JSON.parse(rawText);
            if (parsed && parsed.atlet && parsed.hasil_kalkulasi && parsed.grafik_garis_tren_beban) {
              return sendJson(res, 200, parsed);
            }
          } catch (aiErr: any) {
            console.warn(
              'Gemini API call warning (using deterministic sports science fallback):',
              aiErr?.message || aiErr
            );
          }
        }

        const srpe_load_score = Math.round(durationMinutes * rpe);
        let estimasi_hrtss: number | null = null;
        if (avgHr && avgHr > 40) {
          const hrMax = 208 - 0.7 * usia;
          const pctHrMax = avgHr / hrMax;
          const intensityFactor = pctHrMax >= 0.85 ? 1.2 : pctHrMax >= 0.7 ? 1.0 : 0.8;
          estimasi_hrtss = Math.round(durationMinutes * pctHrMax * intensityFactor);
        }

        let status_beban = 'Optimal';
        if (srpe_load_score < 250) {
          status_beban = 'Ringan';
        } else if (srpe_load_score > 500) {
          status_beban = 'Berat';
        }

        const titik_data = [
          { hari: 'Senin', skor_beban: Math.max(0, Math.round(srpe_load_score * 0.15)) },
          { hari: 'Selasa', skor_beban: Math.max(0, Math.round(srpe_load_score * 0.35)) },
          { hari: 'Rabu', skor_beban: Math.max(0, Math.round(srpe_load_score * 0.5)) },
          { hari: 'Kamis', skor_beban: Math.max(0, Math.round(srpe_load_score * 0.65)) },
          { hari: 'Jumat', skor_beban: Math.max(0, Math.round(srpe_load_score * 0.8)) },
          { hari: 'Sabtu', skor_beban: Math.max(0, Math.round(srpe_load_score * 0.95)) },
          { hari: 'Minggu', skor_beban: srpe_load_score },
        ];

        let analisis_fisiologis = '';
        let rekomendasi_nutrisi_hidrasi = '';
        let rencana_sesi_besok = '';

        if (status_beban === 'Ringan') {
          analisis_fisiologis = `Skor sRPE Load sebesar ${srpe_load_score} AU menunjukkan beban tergolong ringan untuk anak usia ${usia} tahun (${cluster}). Sistem kardiorespirasi berada di zona adaptasi aerobik santai tanpa kelelahan sisa yang berarti.`;
          rekomendasi_nutrisi_hidrasi =
            'Kebutuhan cairan standar 300–400 ml air putih sebelum dan sesudah bermain. Konsumsi camilan buah segar (pisang/pepaya) untuk menjaga cadangan glikogen anak.';
          rencana_sesi_besok =
            'Sesi esok hari aman ditingkatkan dengan fokus drill teknik dinamis 1v1 atau mini game 7v7 berintensitas sedang.';
        } else if (status_beban === 'Optimal') {
          analisis_fisiologis = `Skor sRPE Load sebesar ${srpe_load_score} AU berada di zona optimal (250–500 AU) LTAD untuk usia ${usia} tahun. Terjadi adaptasi neuromuskular dan kardiovaskular positif yang mempercepat peningkatan skil tanpa risiko cedera.`;
          rekomendasi_nutrisi_hidrasi =
            'Konsumsi 400–600 ml air atau air kelapa alami berjangka waktu. Lengkapi dengan asupan gizi seimbang karbohidrat dan protein dalam kurun 45 menit pasca latihan.';
          rencana_sesi_besok =
            'Pertahankan intensitas seimbang. Fokus pada pemahaman ruang 7v7, kelincahan kelenturan, dan sentuhan bola pertama (*first touch*).';
        } else {
          analisis_fisiologis = `Waspada: Skor sRPE Load sebesar ${srpe_load_score} AU (>500 AU) mengindikasikan beban latihan berat dengan akumulasi kelelahan akut yang tinggi pada fisiologi anak usia ${usia} tahun.`;
          rekomendasi_nutrisi_hidrasi =
            'Prioritas hidrasi teratur 600–800 ml air dengan elektrolit alami. Cukupi asupan protein pemulihan serat otot dan pastikan waktu tidur minimal 9–10 jam malam ini.';
          rencana_sesi_besok =
            'Jadwalkan sesi active recovery (pemulihan aktif), fun games berkecepatan rendah, atau istirahat terencana untuk mencegah overtraining.';
        }

        return sendJson(res, 200, {
          atlet: { nama, usia, cluster },
          hasil_kalkulasi: { srpe_load_score, estimasi_hrtss, status_beban },
          grafik_garis_tren_beban: {
            judul_grafik: 'Tren Akumulasi sRPE Load Mingguan',
            sumbu_x_label: 'Hari dalam Seminggu',
            sumbu_y_label: 'Skor Beban (sRPE Load)',
            titik_data,
          },
          report_pelatih: {
            analisis_fisiologis,
            rekomendasi_nutrisi_hidrasi,
            rencana_sesi_besok,
          },
        });
      }

      // --- Players (3-Tier Scoped Read & Protected Write) ---
      if (pathname === '/api/players' && method === 'GET') {
        return sendJson(res, 200, dbStore.getScopedPlayers(authenticatedUser as any));
      }

      if (pathname.startsWith('/api/players/') && !pathname.includes('/archive') && method === 'GET') {
        const id = decodeURIComponent(pathname.replace('/api/players/', ''));
        if (!isStaff && (!isApprovedParent || !linkedPlayerIds.includes(id))) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Anda hanya dapat melihat data atlet yang terhubung dengan akun Anda.',
          });
        }
        const player = dbStore.getPlayerById(id);
        if (!player) return sendJson(res, 404, { error: 'Pemain tidak ditemukan' });
        return sendJson(res, 200, player);
      }

      if (pathname === '/api/players' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menambahkan pemain langsung ke roster resmi.',
          });
        }
        const body = await parseBody(req);
        if (!body.fullName || !body.birthDate || !body.teamId) {
          return sendJson(res, 400, { error: 'Nama lengkap, tanggal lahir, dan tim wajib diisi' });
        }
        const created = dbStore.createPlayer(body);
        return sendJson(res, 201, created);
      }

      if (pathname.startsWith('/api/players/') && method === 'PUT') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Orang tua/wali tidak dapat mengubah database pemain resmi.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/players/', ''));
        const body = await parseBody(req);

        if (!isAdmin) {
          const invalidKeys = Object.keys(body || {}).filter(
            (key) => key !== 'id' && key !== 'updatedAt' && !COACH_ALLOWED_PLAYER_UPDATE_FIELDS.has(key)
          );
          if (invalidKeys.length > 0) {
            return sendJson(res, 403, {
              error: `Akses ditolak: Pelatih hanya dapat memperbarui catatan kepelatihan dan target individu (field tidak diizinkan: ${invalidKeys.join(', ')}).`,
            });
          }
          const sanitizedUpdates: Record<string, any> = {};
          for (const key of COACH_ALLOWED_PLAYER_UPDATE_FIELDS) {
            if (key in body) sanitizedUpdates[key] = body[key];
          }
          const updated = dbStore.updatePlayer(id, sanitizedUpdates);
          if (!updated) return sendJson(res, 404, { error: 'Pemain tidak ditemukan' });
          return sendJson(res, 200, updated);
        }

        const updated = dbStore.updatePlayer(id, body);
        if (!updated) return sendJson(res, 404, { error: 'Pemain tidak ditemukan' });
        return sendJson(res, 200, updated);
      }

      if (pathname.startsWith('/api/players/') && pathname.endsWith('/archive') && method === 'PATCH') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat mengarsipkan atau mengaktifkan kembali pemain.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/players/', '').replace('/archive', ''));
        const body = await parseBody(req);
        const updated = dbStore.archivePlayer(id, body.archived ?? true);
        if (!updated) return sendJson(res, 404, { error: 'Pemain tidak ditemukan' });
        return sendJson(res, 200, updated);
      }

      if (pathname.startsWith('/api/players/') && method === 'DELETE') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menghapus data pemain.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/players/', ''));
        const success = dbStore.deletePlayer(id);
        return sendJson(res, 200, { success });
      }

      if (pathname === '/api/players/import-csv' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat mengimpor data CSV.',
          });
        }
        const body = await parseBody(req);
        const playersList = body.players;
        if (!Array.isArray(playersList) || playersList.length === 0) {
          return sendJson(res, 400, { error: 'Daftar pemain tidak valid' });
        }
        const createdPlayers = [];
        for (const p of playersList) {
          if (p.fullName && p.birthDate) {
            createdPlayers.push(
              dbStore.createPlayer({
                fullName: p.fullName,
                nickname: p.nickname || p.fullName.split(' ')[0],
                birthDate: p.birthDate,
                joinDate: p.joinDate || new Date().toISOString().split('T')[0],
                teamId: p.teamId || 'team-b',
                primaryPosition: p.primaryPosition || 'Gelandang',
                secondaryPosition: p.secondaryPosition || '',
                dominantFoot: p.dominantFoot || 'Kanan',
                guardianName: p.guardianName || 'Orang Tua',
                guardianContact: p.guardianContact || '-',
                guardianRelation: p.guardianRelation || 'Wali',
                status: 'active',
                coachNotes: p.coachNotes || '',
                individualTarget: p.individualTarget || '',
              })
            );
          }
        }
        return sendJson(res, 200, { count: createdPlayers.length, players: createdPlayers });
      }

      // --- Self-Service Player Registrations (Admin + Owning Parent Only) ---
      if (pathname === '/api/registrations' && method === 'GET') {
        if (!isAdmin && !isParentRole) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Data formulir pendaftaran siswa hanya dapat diakses administrator atau pemilik pendaftaran.',
          });
        }
        const all = dbStore.getPlayerRegistrations();
        if (isParentRole) {
          const filtered = all.filter(
            (r) =>
              r.parentId === authenticatedUser.id ||
              (Boolean(r.approvedPlayerId) && linkedPlayerIds.includes(r.approvedPlayerId || ''))
          );
          return sendJson(res, 200, filtered);
        }
        return sendJson(res, 200, all);
      }

      if (pathname === '/api/registrations/check-duplicate' && method === 'GET') {
        const fullName = String(parsedUrl.query?.fullName || '');
        const birthDate = String(parsedUrl.query?.birthDate || '');
        const result = dbStore.checkDuplicatePlayer(fullName, birthDate);
        if (!isAdmin) {
          // Never expose other players' PII to non-admin users during duplicate check
          return sendJson(res, 200, {
            isDuplicate: result.isDuplicate,
            message: result.isDuplicate
              ? 'Atlet dengan nama dan tanggal lahir tersebut sudah tercatat di sistem.'
              : undefined,
          });
        }
        return sendJson(res, 200, result);
      }

      if (pathname.startsWith('/api/registrations/check-status/') && method === 'GET') {
        const regNum = decodeURIComponent(
          pathname.replace('/api/registrations/check-status/', '')
        );
        const reg = dbStore.getRegistrationByNumber(regNum);
        if (!reg) return sendJson(res, 404, { error: 'Nomor registrasi tidak ditemukan' });

        const isOwnerReg =
          reg.parentId === authenticatedUser.id ||
          (Boolean(reg.approvedPlayerId) && linkedPlayerIds.includes(reg.approvedPlayerId || ''));
        if (!isAdmin && !isOwnerReg) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Anda tidak berwenang melihat status pendaftaran ini.',
          });
        }
        return sendJson(res, 200, reg);
      }

      if (pathname.startsWith('/api/registrations/') && pathname.endsWith('/approve') && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menyetujui pendaftaran siswa.',
          });
        }
        const id = decodeURIComponent(
          pathname.replace('/api/registrations/', '').replace('/approve', '')
        );
        const body = await parseBody(req);
        try {
          const resData = dbStore.approvePlayerRegistration(id, {
            teamId: body.teamId,
            adminNotes: body.adminNotes || 'Terverifikasi memenuhi kriteria kelompok usia akademi CFA',
            reviewerName: authenticatedUser.name || 'Administrator CFA',
            overrideDuplicate: true,
          });
          return sendJson(res, 200, { success: true, ...resData });
        } catch (err: any) {
          return sendJson(res, 400, { error: err.message });
        }
      }

      if (pathname.startsWith('/api/registrations/') && pathname.endsWith('/reject') && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menolak pendaftaran.',
          });
        }
        const id = decodeURIComponent(
          pathname.replace('/api/registrations/', '').replace('/reject', '')
        );
        const body = await parseBody(req);
        try {
          const reg = dbStore.rejectPlayerRegistration(
            id,
            body.reason || 'Pengajuan tidak memenuhi persyaratan',
            authenticatedUser.name || 'Admin CFA'
          );
          return sendJson(res, 200, { success: true, registration: reg });
        } catch (err: any) {
          return sendJson(res, 400, { error: err.message });
        }
      }

      if (
        pathname.startsWith('/api/registrations/') &&
        pathname.endsWith('/request-revision') &&
        method === 'POST'
      ) {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat meminta revisi pendaftaran.',
          });
        }
        const id = decodeURIComponent(
          pathname.replace('/api/registrations/', '').replace('/request-revision', '')
        );
        const body = await parseBody(req);
        try {
          const reg = dbStore.requestRevisionPlayerRegistration(
            id,
            body.notes || 'Harap perbaiki data yang belum sesuai',
            authenticatedUser.name || 'Admin CFA'
          );
          return sendJson(res, 200, { success: true, registration: reg });
        } catch (err: any) {
          return sendJson(res, 400, { error: err.message });
        }
      }

      if (pathname === '/api/registrations' && method === 'POST') {
        if (!isAdmin && !isParentRole) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Pendaftaran atlet hanya dapat diajukan oleh orang tua/wali atau administrator.',
          });
        }
        const body = await parseBody(req);
        if (
          !body.fullName ||
          !body.nickname ||
          !body.birthPlace ||
          !body.birthDate ||
          !body.gender ||
          !body.address ||
          !body.school ||
          !body.schoolGrade ||
          !body.primaryPosition ||
          !body.dominantFoot ||
          !body.playingExperience
        ) {
          return sendJson(res, 400, {
            error: 'Semua kolom wajib identitas dan informasi sepak bola harus diisi lengkap',
          });
        }

        const safePayload = isAdmin
          ? { ...body, parentId: body.parentId || authenticatedUser.id }
          : {
              ...body,
              parentId: authenticatedUser.id,
              status: 'pending',
              approvedPlayerId: undefined,
              reviewerName: undefined,
              reviewedAt: undefined,
              assignedTeamId: undefined,
              adminNotes: undefined,
            };

        const created = dbStore.createPlayerRegistration(safePayload);
        return sendJson(res, 201, created);
      }

      if (pathname.startsWith('/api/registrations/') && method === 'GET') {
        const id = decodeURIComponent(pathname.replace('/api/registrations/', ''));
        const reg = dbStore.getPlayerRegistrationById(id);
        if (!reg) return sendJson(res, 404, { error: 'Pendaftaran tidak ditemukan' });

        const isOwnerReg =
          reg.parentId === authenticatedUser.id ||
          (Boolean(reg.approvedPlayerId) && linkedPlayerIds.includes(reg.approvedPlayerId || ''));
        if (!isAdmin && !isOwnerReg) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Anda tidak berwenang mengakses detail pendaftaran ini.',
          });
        }
        return sendJson(res, 200, reg);
      }

      if (pathname.startsWith('/api/registrations/') && method === 'PUT') {
        const id = decodeURIComponent(pathname.replace('/api/registrations/', ''));
        const existing = dbStore.getPlayerRegistrationById(id);
        if (!existing) return sendJson(res, 404, { error: 'Pendaftaran tidak ditemukan' });

        const body = await parseBody(req);
        if (!isAdmin) {
          if (!isParentRole || existing.parentId !== authenticatedUser.id) {
            return sendJson(res, 403, {
              error: 'Akses ditolak: Anda tidak memiliki izin memperbarui pendaftaran ini.',
            });
          }
          if (existing.status !== 'pending' && existing.status !== 'needs_revision') {
            return sendJson(res, 403, {
              error: 'Pendaftaran yang sudah diverifikasi tidak dapat diubah lagi.',
            });
          }
          delete body.status;
          delete body.parentId;
          delete body.reviewerName;
          delete body.reviewedAt;
          delete body.assignedTeamId;
          delete body.approvedPlayerId;
          delete body.adminNotes;
          delete body.registrationNumber;
        }

        const updated = dbStore.updatePlayerRegistration(id, body);
        if (!updated) return sendJson(res, 404, { error: 'Pendaftaran tidak ditemukan' });
        return sendJson(res, 200, updated);
      }

      if (pathname.startsWith('/api/registrations/') && method === 'DELETE') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menghapus data pendaftaran.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/registrations/', ''));
        const success = dbStore.deletePlayerRegistration(id);
        return sendJson(res, 200, { success });
      }

      // --- Matches Data ---
      if (pathname === '/api/matches' && method === 'GET') {
        return sendJson(res, 200, dbStore.getMatches());
      }

      // --- Training Sessions CRUD ---
      if (pathname === '/api/sessions' && method === 'GET') {
        return sendJson(res, 200, dbStore.getSessions());
      }

      if (pathname === '/api/sessions' && method === 'POST') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih/administrator yang dapat membuat sesi latihan.',
          });
        }
        const body = await parseBody(req);
        if (!body.date || !body.focus || !body.teamId) {
          return sendJson(res, 400, { error: 'Tanggal, fokus latihan, dan tim wajib diisi' });
        }
        const created = dbStore.createSession(body);
        return sendJson(res, 201, created);
      }

      if (pathname.startsWith('/api/sessions/') && method === 'PUT') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih/administrator yang dapat mengubah sesi latihan.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/sessions/', ''));
        const body = await parseBody(req);
        const updated = dbStore.updateSession(id, body);
        if (!updated) return sendJson(res, 404, { error: 'Sesi latihan tidak ditemukan' });
        return sendJson(res, 200, updated);
      }

      if (pathname.startsWith('/api/sessions/') && method === 'DELETE') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih/administrator yang dapat menghapus sesi latihan.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/sessions/', ''));
        const success = dbStore.deleteSession(id);
        return sendJson(res, 200, { success });
      }

      // --- Attendance Batch ---
      if (pathname === '/api/attendance/batch' && method === 'POST') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat mencatat kehadiran latihan.',
          });
        }
        const body = await parseBody(req);
        const { sessionId, records } = body;
        if (!sessionId || !Array.isArray(records)) {
          return sendJson(res, 400, { error: 'SessionId dan records wajib disertakan' });
        }
        const saved = dbStore.batchSaveAttendance(sessionId, records);
        return sendJson(res, 200, saved);
      }

      // --- Training Load Batch ---
      if (pathname === '/api/training-load/batch' && method === 'POST') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat mencatat training load.',
          });
        }
        const body = await parseBody(req);
        const { sessionId, records } = body;
        if (!sessionId || !Array.isArray(records)) {
          return sendJson(res, 400, { error: 'SessionId dan records wajib disertakan' });
        }
        const saved = dbStore.batchSaveTrainingLoad(sessionId, records);
        return sendJson(res, 200, saved);
      }

      // --- Evaluations ---
      if (pathname === '/api/evaluations' && method === 'POST') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat mengisi evaluasi teknik dan taktik.',
          });
        }
        const body = await parseBody(req);
        const { id, ...data } = body;
        const saved = dbStore.saveEvaluation(data, id);
        return sendJson(res, 200, saved);
      }

      if (pathname.startsWith('/api/evaluations/') && method === 'DELETE') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat menghapus evaluasi.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/evaluations/', ''));
        const success = dbStore.deleteEvaluation(id);
        return sendJson(res, 200, { success });
      }

      // --- Motor Tests Definitions (Admin Managed) & Results (Staff Managed) ---
      if (pathname === '/api/motor-tests' && method === 'GET') {
        return sendJson(res, 200, dbStore.getMotorTests());
      }

      if (pathname === '/api/motor-tests' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menambah protokol parameter tes motorik.',
          });
        }
        const body = await parseBody(req);
        const created = dbStore.createMotorTest(body);
        return sendJson(res, 201, created);
      }

      if (
        pathname.startsWith('/api/motor-tests/') &&
        !pathname.startsWith('/api/motor-test-results') &&
        method === 'PUT'
      ) {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat memperbarui parameter tes motorik.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/motor-tests/', ''));
        const body = await parseBody(req);
        const updated = dbStore.updateMotorTest(id, body);
        if (!updated) return sendJson(res, 404, { error: 'Tes motorik tidak ditemukan' });
        return sendJson(res, 200, updated);
      }

      if (
        pathname.startsWith('/api/motor-tests/') &&
        !pathname.startsWith('/api/motor-test-results') &&
        method === 'DELETE'
      ) {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menghapus parameter tes motorik.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/motor-tests/', ''));
        const success = dbStore.deleteMotorTest(id);
        return sendJson(res, 200, { success });
      }

      if (pathname === '/api/motor-test-results' && method === 'POST') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat menginput hasil tes motorik.',
          });
        }
        const body = await parseBody(req);
        const { id, ...data } = body;
        const saved = dbStore.saveMotorTestResult(data, id);
        return sendJson(res, 200, saved);
      }

      if (
        pathname.startsWith('/api/motor-test-results/') &&
        pathname.endsWith('/publish') &&
        method === 'PATCH'
      ) {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat memublikasikan hasil tes.',
          });
        }
        const id = decodeURIComponent(
          pathname.replace('/api/motor-test-results/', '').replace('/publish', '')
        );
        const body = await parseBody(req);
        const updated = dbStore.togglePublishMotorTestResult(id, Boolean(body.published));
        if (!updated) return sendJson(res, 404, { error: 'Hasil tes tidak ditemukan' });
        return sendJson(res, 200, updated);
      }

      if (pathname === '/api/motor-test-results/batch-publish' && method === 'POST') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat memublikasikan hasil tes.',
          });
        }
        const body = await parseBody(req);
        const count = dbStore.batchPublishMotorTestResults(body.ids || [], Boolean(body.published));
        return sendJson(res, 200, { success: true, count });
      }

      if (pathname.startsWith('/api/motor-test-results/') && method === 'DELETE') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat menghapus hasil tes motorik.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/motor-test-results/', ''));
        const success = dbStore.deleteMotorTestResult(id);
        return sendJson(res, 200, { success });
      }

      // --- LTAD Goals ---
      if (pathname === '/api/ltad-goals' && method === 'POST') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat menetapkan target LTAD.',
          });
        }
        const body = await parseBody(req);
        const { id, ...data } = body;
        const saved = dbStore.saveLtadGoal(data, id);
        return sendJson(res, 200, saved);
      }

      if (pathname.startsWith('/api/ltad-goals/') && method === 'DELETE') {
        if (!isStaff) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya staf pelatih yang dapat menghapus target LTAD.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/ltad-goals/', ''));
        const success = dbStore.deleteLtadGoal(id);
        return sendJson(res, 200, { success });
      }

      // --- Promotion Reviews (Head Coach & Admin Create/Update, Admin Delete) ---
      if (pathname === '/api/promotion-reviews' && method === 'POST') {
        if (!isHeadCoachOrAdmin) {
          return sendJson(res, 403, {
            error:
              'Akses ditolak: Evaluasi kesiapan promosi Tim A hanya dapat disimpan oleh Kepala Pelatih (Head Coach) atau Administrator.',
          });
        }
        const body = await parseBody(req);
        const { id, ...data } = body;
        const saved = dbStore.savePromotionReview(data, id);
        return sendJson(res, 200, saved);
      }

      if (pathname.startsWith('/api/promotion-reviews/') && method === 'DELETE') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat menghapus rekam jejak evaluasi promosi.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/promotion-reviews/', ''));
        const success = dbStore.deletePromotionReview(id);
        return sendJson(res, 200, { success });
      }

      // --- Users CRUD (Admin Directory & Strict Self-Update Isolation) ---
      if (pathname === '/api/users' && method === 'GET') {
        if (!isAdmin) {
          return sendJson(res, 200, [dbStore.sanitizeUser(authenticatedUser as any)]);
        }
        return sendJson(
          res,
          200,
          dbStore.getUsers().map((u) => dbStore.sanitizeUser(u))
        );
      }

      if (pathname === '/api/users' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat membuat akun pengguna staf secara langsung.',
          });
        }
        const body = await parseBody(req);
        delete body.password;
        delete body.sessionToken;
        const created = dbStore.createUser(body);
        return sendJson(res, 201, dbStore.sanitizeUser(created));
      }

      if (pathname.startsWith('/api/users/') && pathname.endsWith('/approve-parent') && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat menyetujui akun orang tua/wali murid.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/users/', '').replace('/approve-parent', ''));
        const approved = dbStore.approveParentAccount(id, authenticatedUser.name);
        if (!approved) return sendJson(res, 404, { error: 'Akun orang tua tidak ditemukan.' });
        return sendJson(res, 200, { success: true, user: approved });
      }

      if (pathname.startsWith('/api/users/') && pathname.endsWith('/reject-parent') && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat menolak akun orang tua/wali murid.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/users/', '').replace('/reject-parent', ''));
        const body = await parseBody(req);
        const rejected = dbStore.rejectParentAccount(
          id,
          body.reason || 'Ditolak administrator',
          authenticatedUser.name
        );
        if (!rejected) return sendJson(res, 404, { error: 'Akun orang tua tidak ditemukan.' });
        return sendJson(res, 200, { success: true, user: rejected });
      }

      if (pathname.startsWith('/api/users/') && method === 'PUT') {
        const id = decodeURIComponent(pathname.replace('/api/users/', ''));
        const body = await parseBody(req);

        delete body.password;
        delete body.sessionToken;

        if (!isAdmin) {
          if (id !== authenticatedUser.id) {
            return sendJson(res, 403, {
              error: 'Akses ditolak: Anda hanya dapat memperbarui profil akun Anda sendiri.',
            });
          }
          // Strictly prevent privilege escalation or unauthorized linking via profile update
          delete body.role;
          delete body.status;
          delete body.requestedRole;
          delete body.assignedTeamId;
          delete body.linkedPlayerIds;
          delete body.email;
          delete body.approvedAt;
          delete body.approvedBy;
          delete body.rejectionReason;
        }

        const updated = dbStore.updateUser(id, body);
        if (!updated) return sendJson(res, 404, { error: 'Pengguna tidak ditemukan' });
        return sendJson(res, 200, dbStore.sanitizeUser(updated));
      }

      if (pathname.startsWith('/api/users/') && method === 'DELETE') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat menghapus akun pengguna.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/users/', ''));
        const success = dbStore.deleteUser(id);
        return sendJson(res, 200, { success });
      }

      // --- Teams CRUD ---
      if (pathname === '/api/teams' && method === 'GET') {
        return sendJson(res, 200, dbStore.getTeams());
      }

      if (pathname === '/api/teams' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat membuat tim baru.',
          });
        }
        const body = await parseBody(req);
        const created = dbStore.createTeam(body);
        return sendJson(res, 201, created);
      }

      if (pathname.startsWith('/api/teams/') && method === 'PUT') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat memperbarui pengaturan tim.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/teams/', ''));
        const body = await parseBody(req);
        const updated = dbStore.updateTeam(id, body);
        if (!updated) return sendJson(res, 404, { error: 'Tim tidak ditemukan' });
        return sendJson(res, 200, updated);
      }

      if (pathname.startsWith('/api/teams/') && method === 'DELETE') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Hanya administrator yang dapat menghapus tim.',
          });
        }
        const id = decodeURIComponent(pathname.replace('/api/teams/', ''));
        const success = dbStore.deleteTeam(id);
        return sendJson(res, 200, { success });
      }

      // --- PARENT PORTAL ROUTES (Admin & Scoped Parent Governance) ---
      if (pathname === '/api/parent/invite-codes' && method === 'GET') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Daftar kode undangan wali murid hanya dapat diakses administrator.',
          });
        }
        return sendJson(res, 200, dbStore.getParentInviteCodes());
      }

      if (pathname === '/api/parent/invite-codes' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menerbitkan kode undangan baru.',
          });
        }
        const body = await parseBody(req);
        if (!body.playerId) {
          return sendJson(res, 400, { error: 'playerId wajib diisi' });
        }
        const invite = dbStore.createParentInviteCode(
          body.playerId,
          authenticatedUser.name || 'Admin',
          body.relationship || 'Wali'
        );
        return sendJson(res, 201, invite);
      }

      if (pathname === '/api/parent/link-requests' && method === 'GET') {
        if (!isAdmin && !isParentRole) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Permintaan penautan wali murid hanya dapat diakses administrator atau pemilik akun.',
          });
        }
        const all = dbStore.getParentLinkRequests();
        if (isParentRole) {
          return sendJson(
            res,
            200,
            all.filter((r) => r.parentId === authenticatedUser.id)
          );
        }
        return sendJson(res, 200, all);
      }

      if (pathname === '/api/parent/link-requests' && method === 'POST') {
        if (!isAdmin && !isParentRole) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya orang tua/wali atau administrator yang dapat mengajukan penautan anak.',
          });
        }
        const body = await parseBody(req);
        const parentId = isAdmin ? body.parentId || authenticatedUser.id : authenticatedUser.id;
        if (!parentId || !body.playerId) {
          return sendJson(res, 400, { error: 'playerId wajib diisi' });
        }
        if (!isAdmin) {
          delete body.status;
          delete body.reviewedAt;
          delete body.reviewedBy;
        }
        const linkReq = dbStore.createParentLinkRequest({
          ...body,
          parentId,
          parentName: isAdmin ? body.parentName || authenticatedUser.name : authenticatedUser.name,
          parentEmail: isAdmin ? body.parentEmail || authenticatedUser.email : authenticatedUser.email,
          parentPhone: isAdmin ? body.parentPhone : authenticatedUser.phone,
        });
        return sendJson(res, 201, linkReq);
      }

      if (
        pathname.startsWith('/api/parent/link-requests/') &&
        pathname.endsWith('/approve') &&
        method === 'POST'
      ) {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menyetujui penautan akun anak.',
          });
        }
        const id = decodeURIComponent(
          pathname.replace('/api/parent/link-requests/', '').replace('/approve', '')
        );
        const approved = dbStore.approveParentLinkRequest(id, authenticatedUser.name || 'Admin');
        if (!approved) return sendJson(res, 404, { error: 'Permintaan tautan tidak ditemukan' });
        return sendJson(res, 200, approved);
      }

      if (
        pathname.startsWith('/api/parent/link-requests/') &&
        pathname.endsWith('/reject') &&
        method === 'POST'
      ) {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menolak penautan akun anak.',
          });
        }
        const id = decodeURIComponent(
          pathname.replace('/api/parent/link-requests/', '').replace('/reject', '')
        );
        const body = await parseBody(req);
        const rejected = dbStore.rejectParentLinkRequest(
          id,
          body.reason || 'Ditolak admin',
          authenticatedUser.name || 'Admin'
        );
        if (!rejected) return sendJson(res, 404, { error: 'Permintaan tautan tidak ditemukan' });
        return sendJson(res, 200, rejected);
      }

      if (pathname === '/api/parent/direct-link' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menghubungkan profil secara langsung.',
          });
        }
        const body = await parseBody(req);
        if (!body.parentId || !body.playerId) {
          return sendJson(res, 400, { error: 'parentId dan playerId wajib diisi' });
        }
        const success = dbStore.linkParentToPlayer(
          body.parentId,
          body.playerId,
          authenticatedUser.name || 'Admin'
        );
        return sendJson(res, 200, { success });
      }

      if (pathname === '/api/parent/direct-unlink' && method === 'POST') {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat memutuskan tautan akun anak.',
          });
        }
        const body = await parseBody(req);
        if (!body.parentId || !body.playerId) {
          return sendJson(res, 400, { error: 'parentId dan playerId wajib diisi' });
        }
        const success = dbStore.unlinkParentFromPlayer(
          body.parentId,
          body.playerId,
          authenticatedUser.name || 'Admin'
        );
        return sendJson(res, 200, { success });
      }

      if (
        pathname.startsWith('/api/parent/child/') &&
        pathname.endsWith('/basic-info') &&
        method === 'PUT'
      ) {
        const rawPlayerId = pathname
          .replace('/api/parent/child/', '')
          .replace('/basic-info', '');
        const playerId = decodeURIComponent(rawPlayerId);
        const body = await parseBody(req);

        if (!isAdmin) {
          if (!isApprovedParent) {
            return sendJson(res, 403, {
              error: 'Akses ditolak: Akun orang tua/wali Anda belum diverifikasi atau tidak memiliki izin rute ini.',
            });
          }
          if (!linkedPlayerIds.includes(playerId)) {
            return sendJson(res, 403, {
              error: 'Akses ditolak: Anda tidak memiliki izin untuk mengedit pemain ini.',
            });
          }
        }

        const parentId = isAdmin ? body.parentId || authenticatedUser.id : authenticatedUser.id;
        const updated = dbStore.parentUpdateChildBasicInfo(parentId, playerId, body.updates || {});
        return sendJson(res, 200, updated);
      }

      if (pathname === '/api/parent/identity-requests' && method === 'GET') {
        if (!isAdmin && !isParentRole) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Pengajuan perubahan identitas hanya dapat diakses administrator atau orang tua/wali pemohon.',
          });
        }
        const all = dbStore.getChildIdentityChangeRequests();
        if (isParentRole) {
          return sendJson(
            res,
            200,
            all.filter((r) => r.parentId === authenticatedUser.id)
          );
        }
        return sendJson(res, 200, all);
      }

      if (pathname === '/api/parent/identity-requests' && method === 'POST') {
        const body = await parseBody(req);

        if (!isAdmin) {
          if (!isApprovedParent) {
            return sendJson(res, 403, {
              error: 'Akses ditolak: Hanya akun wali terverifikasi yang dapat mengajukan perubahan identitas anak.',
            });
          }
          if (!body.playerId || !linkedPlayerIds.includes(body.playerId)) {
            return sendJson(res, 403, {
              error: 'Akses ditolak: Anda hanya dapat mengajukan perubahan untuk anak yang terhubung.',
            });
          }
          delete body.status;
          delete body.adminNotes;
          delete body.reviewedAt;
          delete body.reviewedBy;
        }

        const parentId = isAdmin ? body.parentId || authenticatedUser.id : authenticatedUser.id;
        if (!parentId || !body.playerId || !body.field || !body.proposedValue) {
          return sendJson(res, 400, { error: 'Semua kolom pengajuan identitas wajib diisi' });
        }
        const created = dbStore.createChildIdentityChangeRequest({
          ...body,
          parentId,
          parentName: isAdmin ? body.parentName || authenticatedUser.name : authenticatedUser.name,
        });
        return sendJson(res, 201, created);
      }

      if (
        pathname.startsWith('/api/parent/identity-requests/') &&
        pathname.endsWith('/approve') &&
        method === 'POST'
      ) {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menyetujui perubahan identitas utama.',
          });
        }
        const id = decodeURIComponent(
          pathname.replace('/api/parent/identity-requests/', '').replace('/approve', '')
        );
        const approved = dbStore.approveChildIdentityChangeRequest(
          id,
          authenticatedUser.name || 'Admin'
        );
        if (!approved) return sendJson(res, 404, { error: 'Permintaan tidak ditemukan' });
        return sendJson(res, 200, approved);
      }

      if (
        pathname.startsWith('/api/parent/identity-requests/') &&
        pathname.endsWith('/reject') &&
        method === 'POST'
      ) {
        if (!isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya administrator yang dapat menolak perubahan identitas utama.',
          });
        }
        const id = decodeURIComponent(
          pathname.replace('/api/parent/identity-requests/', '').replace('/reject', '')
        );
        const body = await parseBody(req);
        const rejected = dbStore.rejectChildIdentityChangeRequest(
          id,
          body.adminNotes || 'Ditolak admin',
          authenticatedUser.name || 'Admin'
        );
        if (!rejected) return sendJson(res, 404, { error: 'Permintaan tidak ditemukan' });
        return sendJson(res, 200, rejected);
      }

      if (pathname === '/api/parent/audit-logs' && method === 'GET') {
        if (!isAdmin && !isParentRole) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Log audit orang tua hanya dapat diakses administrator atau pemilik akun.',
          });
        }
        const playerId = (parsedUrl.query.playerId as string) || undefined;
        const logs = dbStore.getParentAuditLogs(playerId);
        if (isParentRole) {
          return sendJson(
            res,
            200,
            logs.filter((l) => l.parentId === authenticatedUser.id)
          );
        }
        return sendJson(res, 200, logs);
      }

      if (pathname === '/api/parent/add-athlete' && method === 'POST') {
        if (!isParentRole && !isAdmin) {
          return sendJson(res, 403, {
            error: 'Akses ditolak: Hanya akun orang tua atau administrator yang dapat menambahkan atlet ke profil wali.',
          });
        }
        const body = await parseBody(req);
        const parentId = isAdmin ? body.parentId || authenticatedUser.id : authenticatedUser.id;
        try {
          const result = dbStore.addAthleteForParent(parentId, body);
          return sendJson(res, 201, result);
        } catch (err: any) {
          return sendJson(res, 400, { error: err.message });
        }
      }

      return sendJson(res, 404, { error: 'API route not found' });
    } catch (error: any) {
      console.error('API Error:', error);
      return sendJson(res, 500, { error: error.message || 'Internal Server Error' });
    }
  };
}

export const academyApiMiddleware = createAcademyApiMiddleware();

export function academyApiPlugin(): Plugin {
  return {
    name: 'academy-api-plugin',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(academyApiMiddleware);
    },
    configurePreviewServer(server: any) {
      server.middlewares.use(academyApiMiddleware);
    },
  };
}
