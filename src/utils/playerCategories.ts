import type { Player, PlayerCategory } from '../types/database.ts';

export const PLAYER_CATEGORIES: PlayerCategory[] = ['PRO', 'RISING', 'JUNIOR', 'BEGINNER'];

export interface PlayerCategoryMeta {
  id: PlayerCategory;
  label: string;
  birthYearLabel: string;
  shortDesc: string;
  description: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  accentBar: string;
  onDarkBg: string;
  onDarkText: string;
  onDarkBorder: string;
}

export const PLAYER_CATEGORY_META: Record<PlayerCategory, PlayerCategoryMeta> = {
  PRO: {
    id: 'PRO',
    label: 'PRO',
    birthYearLabel: '2012',
    shortDesc: 'Pembinaan lanjutan',
    description:
      'Kategori pemain dengan kelompok usia dan tingkat pembinaan yang lebih lanjut.',
    badgeBg: 'bg-[#0F2744]',
    badgeText: 'text-white',
    badgeBorder: 'border-[#0F2744]',
    accentBar: 'bg-[#0F2744]',
    onDarkBg: 'bg-amber-400/20',
    onDarkText: 'text-amber-200',
    onDarkBorder: 'border-amber-300/40',
  },
  RISING: {
    id: 'RISING',
    label: 'RISING',
    birthYearLabel: '2014–2015',
    shortDesc: 'Pengembangan keterampilan',
    description:
      'Kategori pemain yang sedang mengembangkan kemampuan dan keterampilan sepak bola.',
    badgeBg: 'bg-[#EEF4FB]',
    badgeText: 'text-[#1D4E89]',
    badgeBorder: 'border-[#B9D2EE]',
    accentBar: 'bg-[#1D4E89]',
    onDarkBg: 'bg-sky-400/20',
    onDarkText: 'text-sky-100',
    onDarkBorder: 'border-sky-300/40',
  },
  JUNIOR: {
    id: 'JUNIOR',
    label: 'JUNIOR',
    birthYearLabel: '2016–2017',
    shortDesc: 'Pembinaan usia muda',
    description: 'Kategori pembinaan pemain usia muda.',
    badgeBg: 'bg-teal-50',
    badgeText: 'text-teal-800',
    badgeBorder: 'border-teal-200',
    accentBar: 'bg-teal-600',
    onDarkBg: 'bg-teal-400/20',
    onDarkText: 'text-teal-100',
    onDarkBorder: 'border-teal-300/40',
  },
  BEGINNER: {
    id: 'BEGINNER',
    label: 'BEGINNER',
    birthYearLabel: '2016–2020',
    shortDesc: 'Pemain baru / pemula',
    description:
      'Kelompok pemain baru atau pemula dengan usia dan pengalaman bermain yang beragam.',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-800',
    badgeBorder: 'border-emerald-200',
    accentBar: 'bg-emerald-600',
    onDarkBg: 'bg-emerald-400/20',
    onDarkText: 'text-emerald-100',
    onDarkBorder: 'border-emerald-300/40',
  },
};

export function isValidPlayerCategory(value: unknown): value is PlayerCategory {
  return (
    value === 'PRO' ||
    value === 'RISING' ||
    value === 'JUNIOR' ||
    value === 'BEGINNER'
  );
}

/**
 * Infers a non-destructive default category for legacy players that do not yet
 * have an explicit `playerCategory` stored in Firestore.
 */
export function inferPlayerCategory(
  birthYear: number | undefined,
  playingExperience?: string
): PlayerCategory {
  const exp = (playingExperience || '').toLowerCase();
  const isNovice =
    exp.includes('baru') ||
    exp.includes('pemula') ||
    exp.includes('belum') ||
    exp.includes('kurang dari 6') ||
    exp.includes('< 6');

  if (typeof birthYear === 'number' && Number.isFinite(birthYear)) {
    if (birthYear <= 2013) return 'PRO';
    if (birthYear >= 2014 && birthYear <= 2015) return 'RISING';
    if (birthYear >= 2018) return 'BEGINNER';
    // 2016–2017 overlaps JUNIOR and BEGINNER
    return isNovice ? 'BEGINNER' : 'JUNIOR';
  }

  return isNovice ? 'BEGINNER' : 'JUNIOR';
}

export interface ResolvedPlayerCategory {
  category: PlayerCategory;
  source: 'manual' | 'auto';
  meta: PlayerCategoryMeta;
}

/**
 * Resolves the effective category for a player: always honors explicit Firestore
 * `playerCategory` first, and gracefully falls back to inferred category so
 * existing player records remain intact and categorized immediately.
 */
export function resolvePlayerCategory(
  player: Pick<Player, 'playerCategory' | 'birthYear' | 'playingExperience'>
): ResolvedPlayerCategory {
  if (isValidPlayerCategory(player.playerCategory)) {
    return {
      category: player.playerCategory,
      source: 'manual',
      meta: PLAYER_CATEGORY_META[player.playerCategory],
    };
  }
  const inferred = inferPlayerCategory(player.birthYear, player.playingExperience);
  return {
    category: inferred,
    source: 'auto',
    meta: PLAYER_CATEGORY_META[inferred],
  };
}

export function isBirthYearInCategoryRange(
  birthYear: number | undefined,
  category: PlayerCategory
): boolean {
  if (typeof birthYear !== 'number' || !Number.isFinite(birthYear)) return false;
  switch (category) {
    case 'PRO':
      return birthYear === 2012;
    case 'RISING':
      return birthYear >= 2014 && birthYear <= 2015;
    case 'JUNIOR':
      return birthYear >= 2016 && birthYear <= 2017;
    case 'BEGINNER':
      return birthYear >= 2016 && birthYear <= 2020;
    default:
      return false;
  }
}

export function countPlayersByCategory(
  players: Array<Pick<Player, 'playerCategory' | 'birthYear' | 'playingExperience'>>
): Record<PlayerCategory, number> {
  const counts: Record<PlayerCategory, number> = {
    PRO: 0,
    RISING: 0,
    JUNIOR: 0,
    BEGINNER: 0,
  };
  for (const player of players) {
    const resolved = resolvePlayerCategory(player);
    counts[resolved.category] += 1;
  }
  return counts;
}
