import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase.ts';
import {
  normalizePhotoPosition,
  validateCustomImageUrl,
} from '../utils/imageUtils.ts';
import {
  DEFAULT_PORTAL_SLIDE_INTERVAL_SEC,
  PORTAL_MEDIA_SLOTS,
  PortalMediaOverrides,
  PortalMediaSlotKey,
  ResolvedPortalMedia,
  buildResolvedPortalMediaWithDefaults,
  normalizeSlideIntervalSec,
} from '../utils/portalMediaResolver.ts';

import heroDefaultImg from '../assets/images/hero_landing_football_1796616341054.jpg';
import programTrainDefaultImg from '../assets/images/program_training_football_1796616341287.jpg';
import programRecoveryDefaultImg from '../assets/images/program_recovery_football_1796616340478.jpg';
import showcaseCleatsDefaultImg from '../assets/images/showcase_pitch_cleats_1796616341334.jpg';

export type {
  PortalMediaSlotKey,
  PortalMediaPosKey,
  PortalMediaEnabledKey,
  PortalMediaSlotMeta,
  PortalMediaOverrides,
  PortalBackgroundSlide,
  ResolvedPortalMedia,
} from '../utils/portalMediaResolver.ts';
export {
  PORTAL_MEDIA_SLOTS,
  DEFAULT_PORTAL_SLIDE_INTERVAL_SEC,
  normalizeSlideIntervalSec,
} from '../utils/portalMediaResolver.ts';

export const DEFAULT_PORTAL_MEDIA: Record<PortalMediaSlotKey, string> = {
  photo1: heroDefaultImg,
  photo2: programTrainDefaultImg,
  photo3: programRecoveryDefaultImg,
  photo4: showcaseCleatsDefaultImg,
};

export function buildResolvedPortalMedia(
  overrides: PortalMediaOverrides,
  updatedBy?: string,
  updatedAt?: string
): ResolvedPortalMedia {
  return buildResolvedPortalMediaWithDefaults(DEFAULT_PORTAL_MEDIA, overrides, updatedBy, updatedAt);
}

let cachedResolved: ResolvedPortalMedia | null = null;
const listeners = new Set<(resolved: ResolvedPortalMedia) => void>();

export function getInitialPortalMedia(): ResolvedPortalMedia {
  return cachedResolved || buildResolvedPortalMedia({});
}

export function subscribePortalMediaUpdates(
  listener: (resolved: ResolvedPortalMedia) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function broadcastPortalUpdate(resolved: ResolvedPortalMedia): void {
  cachedResolved = resolved;
  listeners.forEach((fn) => {
    try {
      fn(resolved);
    } catch {
      // Ignore subscriber render error
    }
  });
}

export async function fetchPortalMediaConfig(forceRefresh = false): Promise<ResolvedPortalMedia> {
  if (!forceRefresh && cachedResolved) {
    return cachedResolved;
  }

  try {
    const snap = await getDoc(doc(db, 'appConfig', 'portalMedia'));
    if (!snap.exists()) {
      const fallback = buildResolvedPortalMedia({});
      cachedResolved = fallback;
      return fallback;
    }

    const data = snap.data() as Record<string, any>;
    const resolved = buildResolvedPortalMedia(
      {
        photo1: typeof data.photo1 === 'string' ? data.photo1 : '',
        photo2: typeof data.photo2 === 'string' ? data.photo2 : '',
        photo3: typeof data.photo3 === 'string' ? data.photo3 : '',
        photo4: typeof data.photo4 === 'string' ? data.photo4 : '',
        pos1: data.pos1,
        pos2: data.pos2,
        pos3: data.pos3,
        pos4: data.pos4,
        enabled1: typeof data.enabled1 === 'boolean' ? data.enabled1 : true,
        enabled2: typeof data.enabled2 === 'boolean' ? data.enabled2 : true,
        enabled3: typeof data.enabled3 === 'boolean' ? data.enabled3 : true,
        enabled4: typeof data.enabled4 === 'boolean' ? data.enabled4 : true,
        slideIntervalSec:
          typeof data.slideIntervalSec === 'number'
            ? data.slideIntervalSec
            : DEFAULT_PORTAL_SLIDE_INTERVAL_SEC,
      },
      typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
      typeof data.updatedAt === 'string' ? data.updatedAt : undefined
    );

    cachedResolved = resolved;
    return resolved;
  } catch {
    const fallback = cachedResolved || buildResolvedPortalMedia({});
    cachedResolved = fallback;
    return fallback;
  }
}

export async function savePortalMediaConfig(
  overrides: PortalMediaOverrides,
  updatedByName: string
): Promise<ResolvedPortalMedia> {
  if (!auth.currentUser) {
    throw new Error('Silakan masuk sebagai Administrator untuk menyimpan foto background portal.');
  }

  const sanitizedOverrides: Record<PortalMediaSlotKey, string> = {
    photo1: '',
    photo2: '',
    photo3: '',
    photo4: '',
  };

  let totalBytes = 0;

  for (const slot of PORTAL_MEDIA_SLOTS) {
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
      'Total ukuran semua foto kustom background portal mendekati batas 1 MB server. Kurangi resolusi salah satu foto atau reset ke foto bawaan.'
    );
  }

  const nowIso = new Date().toISOString();
  const payload = {
    id: 'portalMedia',
    photo1: sanitizedOverrides.photo1,
    photo2: sanitizedOverrides.photo2,
    photo3: sanitizedOverrides.photo3,
    photo4: sanitizedOverrides.photo4,
    pos1: normalizePhotoPosition(overrides.pos1, 'center'),
    pos2: normalizePhotoPosition(overrides.pos2, 'center'),
    pos3: normalizePhotoPosition(overrides.pos3, 'center'),
    pos4: normalizePhotoPosition(overrides.pos4, 'center'),
    enabled1: typeof overrides.enabled1 === 'boolean' ? overrides.enabled1 : true,
    enabled2: typeof overrides.enabled2 === 'boolean' ? overrides.enabled2 : true,
    enabled3: typeof overrides.enabled3 === 'boolean' ? overrides.enabled3 : true,
    enabled4: typeof overrides.enabled4 === 'boolean' ? overrides.enabled4 : true,
    slideIntervalSec: normalizeSlideIntervalSec(overrides.slideIntervalSec),
    updatedBy: (updatedByName || auth.currentUser.email || 'Admin CFA').slice(0, 120),
    updatedAt: nowIso,
  };

  await setDoc(doc(db, 'appConfig', 'portalMedia'), payload);

  const resolved = buildResolvedPortalMedia(
    {
      ...sanitizedOverrides,
      pos1: payload.pos1,
      pos2: payload.pos2,
      pos3: payload.pos3,
      pos4: payload.pos4,
      enabled1: payload.enabled1,
      enabled2: payload.enabled2,
      enabled3: payload.enabled3,
      enabled4: payload.enabled4,
      slideIntervalSec: payload.slideIntervalSec,
    },
    payload.updatedBy,
    payload.updatedAt
  );
  broadcastPortalUpdate(resolved);
  return resolved;
}
