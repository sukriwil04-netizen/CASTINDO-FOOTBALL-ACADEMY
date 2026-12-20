import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase.ts';
import {
  PhotoPositionPreset,
  normalizePhotoPosition,
  validateCustomImageUrl,
} from '../utils/imageUtils.ts';

import heroDefaultImg from '../assets/images/hero_landing_football_1796616341054.jpg';
import programTrainDefaultImg from '../assets/images/program_training_football_1796616341287.jpg';
import programRecoveryDefaultImg from '../assets/images/program_recovery_football_1796616340478.jpg';
import showcaseCleatsDefaultImg from '../assets/images/showcase_pitch_cleats_1796616341334.jpg';
import sidelinePortraitDefaultImg from '../assets/images/soccer_sideline_portrait_1796616380206.jpg';

export type LandingMediaSlotKey =
  | 'heroPhoto'
  | 'programTrainPhoto'
  | 'programRecoveryPhoto'
  | 'eventsShowcasePhoto'
  | 'quoteFeaturePhoto';

export type LandingMediaPosKey =
  | 'heroPos'
  | 'programTrainPos'
  | 'programRecoveryPos'
  | 'eventsShowcasePos'
  | 'quoteFeaturePos';

export interface LandingMediaSlotMeta {
  key: LandingMediaSlotKey;
  posKey: LandingMediaPosKey;
  defaultPosition: PhotoPositionPreset;
  aspectRatio: number;
  label: string;
  sectionLabel: string;
  aspectHint: string;
  maxDataUrlChars: number;
  maxWidth: number;
  maxHeight: number;
}

export const LANDING_MEDIA_SLOTS: LandingMediaSlotMeta[] = [
  {
    key: 'heroPhoto',
    posKey: 'heroPos',
    defaultPosition: 'center',
    aspectRatio: 16 / 9,
    label: 'Foto Hero Utama',
    sectionLabel: 'Spanduk Atas (16:9)',
    aspectHint: 'Lanskap lebar 16:9 (ideal 1400×788 px)',
    maxDataUrlChars: 185_000,
    maxWidth: 1400,
    maxHeight: 820,
  },
  {
    key: 'programTrainPhoto',
    posKey: 'programTrainPos',
    defaultPosition: 'center',
    aspectRatio: 4 / 3,
    label: 'Foto Kartu Program Teknik',
    sectionLabel: 'Kartu Kiri (4:3)',
    aspectHint: 'Lanskap 4:3 (ideal 1000×750 px)',
    maxDataUrlChars: 165_000,
    maxWidth: 1000,
    maxHeight: 750,
  },
  {
    key: 'programRecoveryPhoto',
    posKey: 'programRecoveryPos',
    defaultPosition: 'center',
    aspectRatio: 4 / 3,
    label: 'Foto Kartu Pemulihan & Fisik',
    sectionLabel: 'Kartu Kanan (4:3)',
    aspectHint: 'Lanskap 4:3 (ideal 1000×750 px)',
    maxDataUrlChars: 165_000,
    maxWidth: 1000,
    maxHeight: 750,
  },
  {
    key: 'eventsShowcasePhoto',
    posKey: 'eventsShowcasePos',
    defaultPosition: 'center',
    aspectRatio: 4 / 3,
    label: 'Foto Aksi Lapangan (Program)',
    sectionLabel: 'Kartu Gelap Tengah (4:3)',
    aspectHint: 'Lanskap / Persegi 4:3 (ideal 960×720 px)',
    maxDataUrlChars: 165_000,
    maxWidth: 960,
    maxHeight: 720,
  },
  {
    key: 'quoteFeaturePhoto',
    posKey: 'quoteFeaturePos',
    defaultPosition: 'top',
    aspectRatio: 1,
    label: 'Foto Filosofi & Pelatih',
    sectionLabel: 'Kartu Kutipan Bawah (1:1)',
    aspectHint: 'Persegi / Potret 1:1 (ideal 800×800 px)',
    maxDataUrlChars: 165_000,
    maxWidth: 800,
    maxHeight: 800,
  },
];

export const DEFAULT_LANDING_MEDIA: Record<LandingMediaSlotKey, string> = {
  heroPhoto: heroDefaultImg,
  programTrainPhoto: programTrainDefaultImg,
  programRecoveryPhoto: programRecoveryDefaultImg,
  eventsShowcasePhoto: showcaseCleatsDefaultImg,
  quoteFeaturePhoto: sidelinePortraitDefaultImg,
};

export interface LandingMediaOverrides {
  heroPhoto?: string;
  programTrainPhoto?: string;
  programRecoveryPhoto?: string;
  eventsShowcasePhoto?: string;
  quoteFeaturePhoto?: string;
  heroPos?: PhotoPositionPreset;
  programTrainPos?: PhotoPositionPreset;
  programRecoveryPos?: PhotoPositionPreset;
  eventsShowcasePos?: PhotoPositionPreset;
  quoteFeaturePos?: PhotoPositionPreset;
}

export interface ResolvedLandingMedia {
  values: Record<LandingMediaSlotKey, string>;
  positions: Record<LandingMediaSlotKey, PhotoPositionPreset>;
  overrides: LandingMediaOverrides;
  updatedBy?: string;
  updatedAt?: string;
}

function buildResolved(
  overrides: LandingMediaOverrides,
  updatedBy?: string,
  updatedAt?: string
): ResolvedLandingMedia {
  const cleanOverrides: LandingMediaOverrides = {};
  const values: Record<LandingMediaSlotKey, string> = { ...DEFAULT_LANDING_MEDIA };
  const positions: Record<LandingMediaSlotKey, PhotoPositionPreset> = {
    heroPhoto: 'center',
    programTrainPhoto: 'center',
    programRecoveryPhoto: 'center',
    eventsShowcasePhoto: 'center',
    quoteFeaturePhoto: 'top',
  };

  for (const slot of LANDING_MEDIA_SLOTS) {
    const raw = (overrides[slot.key] || '').trim();
    if (raw) {
      const check = validateCustomImageUrl(raw, slot.maxDataUrlChars);
      if (check.valid && check.normalized) {
        cleanOverrides[slot.key] = check.normalized;
        values[slot.key] = check.normalized;
      }
    }

    const rawPos = overrides[slot.posKey];
    const resolvedPos = normalizePhotoPosition(rawPos, slot.defaultPosition);
    positions[slot.key] = resolvedPos;
    if (rawPos && resolvedPos) {
      cleanOverrides[slot.posKey] = resolvedPos;
    }
  }

  return {
    values,
    positions,
    overrides: cleanOverrides,
    updatedBy,
    updatedAt,
  };
}

let cachedResolved: ResolvedLandingMedia | null = null;
const listeners = new Set<(resolved: ResolvedLandingMedia) => void>();

export function getInitialLandingMedia(): ResolvedLandingMedia {
  return cachedResolved || buildResolved({});
}

export function subscribeLandingMediaUpdates(
  listener: (resolved: ResolvedLandingMedia) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function broadcastUpdate(resolved: ResolvedLandingMedia): void {
  cachedResolved = resolved;
  listeners.forEach((fn) => {
    try {
      fn(resolved);
    } catch {
      // Ignore subscriber render error
    }
  });
}

export async function fetchLandingMediaConfig(forceRefresh = false): Promise<ResolvedLandingMedia> {
  if (!forceRefresh && cachedResolved) {
    return cachedResolved;
  }

  try {
    const snap = await getDoc(doc(db, 'appConfig', 'landingMedia'));
    if (!snap.exists()) {
      const fallback = buildResolved({});
      cachedResolved = fallback;
      return fallback;
    }

    const data = snap.data() as Record<string, any>;
    const resolved = buildResolved(
      {
        heroPhoto: typeof data.heroPhoto === 'string' ? data.heroPhoto : '',
        programTrainPhoto: typeof data.programTrainPhoto === 'string' ? data.programTrainPhoto : '',
        programRecoveryPhoto:
          typeof data.programRecoveryPhoto === 'string' ? data.programRecoveryPhoto : '',
        eventsShowcasePhoto:
          typeof data.eventsShowcasePhoto === 'string' ? data.eventsShowcasePhoto : '',
        quoteFeaturePhoto: typeof data.quoteFeaturePhoto === 'string' ? data.quoteFeaturePhoto : '',
        heroPos: data.heroPos,
        programTrainPos: data.programTrainPos,
        programRecoveryPos: data.programRecoveryPos,
        eventsShowcasePos: data.eventsShowcasePos,
        quoteFeaturePos: data.quoteFeaturePos,
      },
      typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
      typeof data.updatedAt === 'string' ? data.updatedAt : undefined
    );

    cachedResolved = resolved;
    return resolved;
  } catch {
    // Seamless offline / unprovisioned fallback
    const fallback = cachedResolved || buildResolved({});
    cachedResolved = fallback;
    return fallback;
  }
}

export async function saveLandingMediaConfig(
  overrides: LandingMediaOverrides,
  updatedByName: string
): Promise<ResolvedLandingMedia> {
  if (!auth.currentUser) {
    throw new Error('Silakan masuk sebagai Administrator untuk menyimpan perubahan foto.');
  }

  const sanitizedOverrides: Record<LandingMediaSlotKey, string> = {
    heroPhoto: '',
    programTrainPhoto: '',
    programRecoveryPhoto: '',
    eventsShowcasePhoto: '',
    quoteFeaturePhoto: '',
  };

  let totalBytes = 0;

  for (const slot of LANDING_MEDIA_SLOTS) {
    const raw = (overrides[slot.key] || '').trim();
    if (!raw) {
      sanitizedOverrides[slot.key] = '';
      continue;
    }

    const validation = validateCustomImageUrl(raw, slot.maxDataUrlChars);
    if (!validation.valid) {
      throw new Error(`${slot.label}: ${validation.reason || 'Format foto tidak valid.'}`);
    }

    sanitizedOverrides[slot.key] = validation.normalized;
    totalBytes += validation.normalized.length;
  }

  if (totalBytes > 860_000) {
    throw new Error(
      'Total ukuran semua foto kustom mendekati batas 1 MB server. Kurangi resolusi salah satu foto atau kembalikan ke foto default.'
    );
  }

  const nowIso = new Date().toISOString();
  const payload = {
    id: 'landingMedia',
    heroPhoto: sanitizedOverrides.heroPhoto,
    programTrainPhoto: sanitizedOverrides.programTrainPhoto,
    programRecoveryPhoto: sanitizedOverrides.programRecoveryPhoto,
    eventsShowcasePhoto: sanitizedOverrides.eventsShowcasePhoto,
    quoteFeaturePhoto: sanitizedOverrides.quoteFeaturePhoto,
    heroPos: normalizePhotoPosition(overrides.heroPos, 'center'),
    programTrainPos: normalizePhotoPosition(overrides.programTrainPos, 'center'),
    programRecoveryPos: normalizePhotoPosition(overrides.programRecoveryPos, 'center'),
    eventsShowcasePos: normalizePhotoPosition(overrides.eventsShowcasePos, 'center'),
    quoteFeaturePos: normalizePhotoPosition(overrides.quoteFeaturePos, 'top'),
    updatedBy: (updatedByName || auth.currentUser.email || 'Admin CFA').slice(0, 120),
    updatedAt: nowIso,
  };

  await setDoc(doc(db, 'appConfig', 'landingMedia'), payload);

  const resolved = buildResolved(
    {
      ...sanitizedOverrides,
      heroPos: payload.heroPos,
      programTrainPos: payload.programTrainPos,
      programRecoveryPos: payload.programRecoveryPos,
      eventsShowcasePos: payload.eventsShowcasePos,
      quoteFeaturePos: payload.quoteFeaturePos,
    },
    payload.updatedBy,
    payload.updatedAt
  );
  broadcastUpdate(resolved);
  return resolved;
}
