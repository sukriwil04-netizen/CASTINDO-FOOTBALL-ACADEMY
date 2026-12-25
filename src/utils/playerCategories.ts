import type {
  AttendanceRecord,
  Player,
  PlayerCategory,
  PlayerCategoryId,
  TrainingSession,
  TrainingSessionCategory,
  TrainingSessionCategoryId,
} from '../types/database.ts';

export const PLAYER_CATEGORIES: PlayerCategory[] = ['PRO', 'RISING', 'JUNIOR', 'BEGINNER'];

export const PLAYER_CATEGORY_ID_MAP: Record<PlayerCategory, PlayerCategoryId> = {
  PRO: 'CAT-PRO',
  RISING: 'CAT-RISING',
  JUNIOR: 'CAT-JUNIOR',
  BEGINNER: 'CAT-BEGINNER',
};

export const ID_TO_PLAYER_CATEGORY_MAP: Record<PlayerCategoryId, PlayerCategory> = {
  'CAT-PRO': 'PRO',
  'CAT-RISING': 'RISING',
  'CAT-JUNIOR': 'JUNIOR',
  'CAT-BEGINNER': 'BEGINNER',
};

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

export function isValidPlayerCategoryId(value: unknown): value is PlayerCategoryId {
  return (
    value === 'CAT-PRO' ||
    value === 'CAT-RISING' ||
    value === 'CAT-JUNIOR' ||
    value === 'CAT-BEGINNER'
  );
}

export function isValidSessionCategory(value: unknown): value is TrainingSessionCategory {
  return value === 'ALL' || isValidPlayerCategory(value);
}

export function isValidSessionCategoryId(value: unknown): value is TrainingSessionCategoryId {
  return value === 'ALL' || isValidPlayerCategoryId(value);
}

export function getPlayerCategoryId(category: PlayerCategory): PlayerCategoryId {
  return PLAYER_CATEGORY_ID_MAP[category];
}

export function getSessionCategoryId(
  category: TrainingSessionCategory
): TrainingSessionCategoryId {
  if (category === 'ALL') return 'ALL';
  return PLAYER_CATEGORY_ID_MAP[category];
}

export function getCategoryFromId(
  id: string | undefined | null
): TrainingSessionCategory | null {
  if (!id) return null;
  if (id === 'ALL') return 'ALL';
  if (isValidPlayerCategoryId(id)) return ID_TO_PLAYER_CATEGORY_MAP[id];
  return null;
}

/**
 * STRICT explicit category check for schedule & attendance integration.
 * Never auto-infers from birth year so uncategorized players are surfaced
 * with a warning instead of silently placed into another group.
 */
export function getExplicitPlayerCategory(
  player: Pick<Player, 'playerCategory'> | null | undefined
): PlayerCategory | null {
  if (!player) return null;
  return isValidPlayerCategory(player.playerCategory) ? player.playerCategory : null;
}

/**
 * Resolves the canonical category and ID of a training session.
 * Prefers `playerCategoryId` as the primary relational reference, then `playerCategory`.
 * Returns null for legacy sessions created before category integration.
 */
export function resolveSessionCategory(
  session: Pick<TrainingSession, 'playerCategory' | 'playerCategoryId' | 'teamId'> | null | undefined
): {
  category: TrainingSessionCategory;
  categoryId: TrainingSessionCategoryId;
  isLegacy: boolean;
} | null {
  if (!session) return null;
  const fromId = getCategoryFromId(session.playerCategoryId);
  if (fromId) {
    return {
      category: fromId,
      categoryId: getSessionCategoryId(fromId),
      isLegacy: false,
    };
  }
  if (isValidSessionCategory(session.playerCategory)) {
    return {
      category: session.playerCategory,
      categoryId: getSessionCategoryId(session.playerCategory),
      isLegacy: false,
    };
  }
  return null;
}

export interface SessionCategoryDisplayMeta {
  category: TrainingSessionCategory | 'LEGACY';
  categoryId: TrainingSessionCategoryId | 'LEGACY';
  label: string;
  shortLabel: string;
  birthYearLabel: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  onDarkBg: string;
  onDarkText: string;
  onDarkBorder: string;
}

export function getSessionCategoryDisplayMeta(
  session: Pick<TrainingSession, 'playerCategory' | 'playerCategoryId' | 'teamId'> | null | undefined,
  legacyTeamName?: string
): SessionCategoryDisplayMeta {
  const resolved = resolveSessionCategory(session);
  if (resolved && resolved.category !== 'ALL') {
    const meta = PLAYER_CATEGORY_META[resolved.category];
    return {
      category: resolved.category,
      categoryId: resolved.categoryId,
      label: `${meta.label} (Kelahiran ${meta.birthYearLabel})`,
      shortLabel: meta.label,
      birthYearLabel: meta.birthYearLabel,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
      badgeBorder: meta.badgeBorder,
      onDarkBg: meta.onDarkBg,
      onDarkText: meta.onDarkText,
      onDarkBorder: meta.onDarkBorder,
    };
  }
  if (resolved && resolved.category === 'ALL') {
    return {
      category: 'ALL',
      categoryId: 'ALL',
      label: 'Semua Kelompok (Seluruh Akademi)',
      shortLabel: 'SEMUA KELOMPOK',
      birthYearLabel: 'Seluruh Akademi',
      badgeBg: 'bg-slate-100',
      badgeText: 'text-[#0F2744]',
      badgeBorder: 'border-slate-300',
      onDarkBg: 'bg-white/15',
      onDarkText: 'text-white',
      onDarkBorder: 'border-white/30',
    };
  }
  const fallbackName =
    session?.teamId === 'all'
      ? 'Semua Kelompok (Legacy)'
      : legacyTeamName || session?.teamId || 'Belum Ditetapkan';
  return {
    category: 'LEGACY',
    categoryId: 'LEGACY',
    label: fallbackName,
    shortLabel: session?.teamId === 'all' ? 'SEMUA TIM' : fallbackName,
    birthYearLabel: 'Sesi Lama',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-900',
    badgeBorder: 'border-amber-200',
    onDarkBg: 'bg-amber-400/20',
    onDarkText: 'text-amber-100',
    onDarkBorder: 'border-amber-300/40',
  };
}

export function getPlayersForTrainingSession(
  activePlayers: Player[],
  session: Pick<TrainingSession, 'id' | 'teamId' | 'playerCategory' | 'playerCategoryId'> | null | undefined,
  attendanceRecords: Array<Pick<AttendanceRecord, 'sessionId' | 'playerId'>> = [],
  options?: { includeAllForAdmin?: boolean }
): {
  matchedPlayers: Player[];
  uncategorizedPlayers: Player[];
  resolvedCategory: ReturnType<typeof resolveSessionCategory>;
  extraRecordedCount: number;
} {
  if (!session) {
    return {
      matchedPlayers: [],
      uncategorizedPlayers: [],
      resolvedCategory: null,
      extraRecordedCount: 0,
    };
  }

  // Deduplicate input players by ID to guarantee zero duplicate rows
  const byId = new Map<string, Player>();
  for (const p of activePlayers) {
    if (p && p.id && !byId.has(p.id)) {
      byId.set(p.id, p);
    }
  }
  const uniquePlayers = Array.from(byId.values());

  const attendingIds = new Set(
    attendanceRecords
      .filter((a) => a && a.sessionId === session.id && a.playerId)
      .map((a) => a.playerId)
  );

  const resolvedCategory = resolveSessionCategory(session);
  const uncategorizedPlayers = uniquePlayers.filter(
    (p) => getExplicitPlayerCategory(p) === null
  );

  if (options?.includeAllForAdmin) {
    return {
      matchedPlayers: uniquePlayers,
      uncategorizedPlayers,
      resolvedCategory,
      extraRecordedCount: 0,
    };
  }

  // Category-integrated session (PRO / RISING / JUNIOR / BEGINNER)
  if (resolvedCategory && resolvedCategory.category !== 'ALL') {
    const matchedByCategory = uniquePlayers.filter(
      (p) => getExplicitPlayerCategory(p) === resolvedCategory.category
    );
    const matchedIds = new Set(matchedByCategory.map((p) => p.id));
    // Preserve historical attendance records even if player category changed later
    const extraHistorical = uniquePlayers.filter(
      (p) => attendingIds.has(p.id) && !matchedIds.has(p.id)
    );
    return {
      matchedPlayers: [...matchedByCategory, ...extraHistorical],
      uncategorizedPlayers,
      resolvedCategory,
      extraRecordedCount: extraHistorical.length,
    };
  }

  // Academy-wide session ('ALL')
  if (resolvedCategory && resolvedCategory.category === 'ALL') {
    return {
      matchedPlayers: uniquePlayers,
      uncategorizedPlayers,
      resolvedCategory,
      extraRecordedCount: 0,
    };
  }

  // Legacy session without category field: preserve original teamId matching
  if (!session.teamId || session.teamId === 'all') {
    return {
      matchedPlayers: uniquePlayers,
      uncategorizedPlayers,
      resolvedCategory: null,
      extraRecordedCount: 0,
    };
  }
  const matchedByTeam = uniquePlayers.filter((p) => p.teamId === session.teamId);
  const matchedIds = new Set(matchedByTeam.map((p) => p.id));
  const extraHistorical = uniquePlayers.filter(
    (p) => attendingIds.has(p.id) && !matchedIds.has(p.id)
  );
  return {
    matchedPlayers: [...matchedByTeam, ...extraHistorical],
    uncategorizedPlayers,
    resolvedCategory: null,
    extraRecordedCount: extraHistorical.length,
  };
}

/**
 * Resolves the historical category label for an attendance record.
 * Always honors the saved snapshot (`playerCategory` / `playerCategoryId`) on the record first
 * so changing a player's category later never mutates past attendance history.
 */
export function resolveAttendanceRecordCategory(
  record: Pick<AttendanceRecord, 'playerCategory' | 'playerCategoryId'> | null | undefined,
  player?: Pick<Player, 'playerCategory'> | null
): PlayerCategory | null {
  if (record) {
    const fromId = getCategoryFromId(record.playerCategoryId);
    if (fromId && fromId !== 'ALL') return fromId;
    if (isValidPlayerCategory(record.playerCategory)) return record.playerCategory;
  }
  return getExplicitPlayerCategory(player);
}

