import {
  PhotoPositionPreset,
  normalizePhotoPosition,
  validateCustomImageUrl,
} from './imageUtils.ts';

export type PortalMediaSlotKey = 'photo1' | 'photo2' | 'photo3' | 'photo4';
export type PortalMediaPosKey = 'pos1' | 'pos2' | 'pos3' | 'pos4';
export type PortalMediaEnabledKey = 'enabled1' | 'enabled2' | 'enabled3' | 'enabled4';

export interface PortalMediaSlotMeta {
  key: PortalMediaSlotKey;
  posKey: PortalMediaPosKey;
  enabledKey: PortalMediaEnabledKey;
  defaultPosition: PhotoPositionPreset;
  aspectRatio: number;
  label: string;
  sectionLabel: string;
  aspectHint: string;
  maxDataUrlChars: number;
  maxWidth: number;
  maxHeight: number;
}

export const PORTAL_MEDIA_SLOTS: PortalMediaSlotMeta[] = [
  {
    key: 'photo1',
    posKey: 'pos1',
    enabledKey: 'enabled1',
    defaultPosition: 'center',
    aspectRatio: 16 / 9,
    label: 'Foto Background 1 (Utama)',
    sectionLabel: 'Slide Portal 1 (16:9)',
    aspectHint: 'Lanskap layar penuh 16:9 (ideal 1440×810 px)',
    maxDataUrlChars: 190_000,
    maxWidth: 1440,
    maxHeight: 860,
  },
  {
    key: 'photo2',
    posKey: 'pos2',
    enabledKey: 'enabled2',
    defaultPosition: 'center',
    aspectRatio: 16 / 9,
    label: 'Foto Background 2',
    sectionLabel: 'Slide Portal 2 (16:9)',
    aspectHint: 'Lanskap layar penuh 16:9 (ideal 1440×810 px)',
    maxDataUrlChars: 190_000,
    maxWidth: 1440,
    maxHeight: 860,
  },
  {
    key: 'photo3',
    posKey: 'pos3',
    enabledKey: 'enabled3',
    defaultPosition: 'center',
    aspectRatio: 16 / 9,
    label: 'Foto Background 3',
    sectionLabel: 'Slide Portal 3 (16:9)',
    aspectHint: 'Lanskap layar penuh 16:9 (ideal 1440×810 px)',
    maxDataUrlChars: 190_000,
    maxWidth: 1440,
    maxHeight: 860,
  },
  {
    key: 'photo4',
    posKey: 'pos4',
    enabledKey: 'enabled4',
    defaultPosition: 'center',
    aspectRatio: 16 / 9,
    label: 'Foto Background 4',
    sectionLabel: 'Slide Portal 4 (16:9)',
    aspectHint: 'Lanskap layar penuh 16:9 (ideal 1440×810 px)',
    maxDataUrlChars: 190_000,
    maxWidth: 1440,
    maxHeight: 860,
  },
];

export const DEFAULT_PORTAL_SLIDE_INTERVAL_SEC = 6;

export interface PortalMediaOverrides {
  photo1?: string;
  photo2?: string;
  photo3?: string;
  photo4?: string;
  pos1?: PhotoPositionPreset;
  pos2?: PhotoPositionPreset;
  pos3?: PhotoPositionPreset;
  pos4?: PhotoPositionPreset;
  enabled1?: boolean;
  enabled2?: boolean;
  enabled3?: boolean;
  enabled4?: boolean;
  slideIntervalSec?: number;
}

export interface PortalBackgroundSlide {
  key: PortalMediaSlotKey;
  url: string;
  position: PhotoPositionPreset;
  isCustom: boolean;
}

export interface ResolvedPortalMedia {
  values: Record<PortalMediaSlotKey, string>;
  positions: Record<PortalMediaSlotKey, PhotoPositionPreset>;
  enabled: Record<PortalMediaSlotKey, boolean>;
  activeSlides: PortalBackgroundSlide[];
  slideIntervalSec: number;
  overrides: PortalMediaOverrides;
  updatedBy?: string;
  updatedAt?: string;
}

export function normalizeSlideIntervalSec(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return DEFAULT_PORTAL_SLIDE_INTERVAL_SEC;
  return Math.min(20, Math.max(4, Math.round(num)));
}

export function buildResolvedPortalMediaWithDefaults(
  defaults: Record<PortalMediaSlotKey, string>,
  overrides: PortalMediaOverrides,
  updatedBy?: string,
  updatedAt?: string
): ResolvedPortalMedia {
  const cleanOverrides: PortalMediaOverrides = {};
  const values: Record<PortalMediaSlotKey, string> = { ...defaults };
  const positions: Record<PortalMediaSlotKey, PhotoPositionPreset> = {
    photo1: 'center',
    photo2: 'center',
    photo3: 'center',
    photo4: 'center',
  };
  const enabled: Record<PortalMediaSlotKey, boolean> = {
    photo1: true,
    photo2: true,
    photo3: true,
    photo4: true,
  };

  for (const slot of PORTAL_MEDIA_SLOTS) {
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

    const rawEnabled = overrides[slot.enabledKey];
    const isEnabled = typeof rawEnabled === 'boolean' ? rawEnabled : true;
    enabled[slot.key] = isEnabled;
    if (typeof rawEnabled === 'boolean') {
      cleanOverrides[slot.enabledKey] = rawEnabled;
    }
  }

  const slideIntervalSec = normalizeSlideIntervalSec(overrides.slideIntervalSec);
  if (typeof overrides.slideIntervalSec === 'number') {
    cleanOverrides.slideIntervalSec = slideIntervalSec;
  }

  const activeSlides: PortalBackgroundSlide[] = PORTAL_MEDIA_SLOTS.filter(
    (slot) => enabled[slot.key]
  ).map((slot) => ({
    key: slot.key,
    url: values[slot.key],
    position: positions[slot.key],
    isCustom: Boolean(cleanOverrides[slot.key]),
  }));

  return {
    values,
    positions,
    enabled,
    activeSlides,
    slideIntervalSec,
    overrides: cleanOverrides,
    updatedBy,
    updatedAt,
  };
}
